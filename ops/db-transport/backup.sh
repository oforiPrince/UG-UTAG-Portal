#!/usr/bin/env bash
set -euo pipefail
umask 077

directory="$(cd "$(dirname "$0")" && pwd)"
destination="${DB_ARCHIVE_DIRECTORY:?Set the off-host database archive directory}"
client_image="${DB_BACKUP_IMAGE:?Set the installed PostgreSQL client image}"
network="${DB_TRANSPORT_NETWORK:-ug-utag-portal_default}"
recipient="$(<"${directory}/recipient.txt")"
pgpass="${directory}/backup-credentials/pgpass"
[[ -d "${destination}" && -r "${pgpass}" && "${recipient}" =~ ^[0-9A-F]{40}$ ]]

exec 9>"${destination}/.backup.lock"
flock -n 9 || exit 0
free_kib="$(df -Pk "${destination}" | awk 'NR == 2 {print $4}')"
[[ "${free_kib}" =~ ^[0-9]+$ && "${free_kib}" -ge 5242880 ]] || {
  echo 'Less than 5 GiB available for the PostgreSQL archive' >&2
  exit 1
}

timestamp="$(date -u +%Y%m%dT%H%M%SZ)"
archive="utagdb2-${timestamp}.dump.gpg"
scratch="$(mktemp -d "${destination}/.pending.XXXXXXXX")"
restore_pid=''
cleanup() {
  local status=$?
  if [[ -n "${restore_pid}" ]]; then
    kill "${restore_pid}" 2>/dev/null || true
    wait "${restore_pid}" 2>/dev/null || true
  fi
  for file in dump.fifo "${archive}" "${archive}.sha256" last-success; do
    if [[ -e "${scratch}/${file}" ]]; then unlink "${scratch}/${file}"; fi
  done
  rmdir "${scratch}"
  exit "${status}"
}
trap cleanup EXIT
trap 'exit 143' HUP INT TERM

mkfifo -m 600 "${scratch}/dump.fifo"
docker run --rm -i --pull never --network none --entrypoint pg_restore \
  "${client_image}" --exit-on-error --file=/dev/null <"${scratch}/dump.fifo" &
restore_pid=$!
docker run --rm --pull never --network "${network}" --user "$(id -u):$(id -g)" \
  -e PGSSLMODE=require -e PGCONNECT_TIMEOUT=10 -e PGPASSFILE=/run/utag-pgpass \
  --mount "type=bind,source=${pgpass},target=/run/utag-pgpass,readonly" \
  --entrypoint pg_dump "${client_image}" --no-password --host utagdb2-private \
  --username utag_portal_app --dbname utag_portal --format custom --no-owner \
  | tee "${scratch}/dump.fifo" \
  | gpg --no-options --homedir "${directory}/backup-keyring" --batch \
      --trust-model always --recipient "${recipient}" --compress-algo none \
      --encrypt --output "${scratch}/${archive}"
wait "${restore_pid}"
restore_pid=''

(
  cd "${scratch}"
  sha256sum "${archive}" > "${archive}.sha256"
  sha256sum --check "${archive}.sha256"
)
mv "${scratch}/${archive}" "${scratch}/${archive}.sha256" "${destination}/"
printf '%s %s\n' "${timestamp}" "${archive}" > "${scratch}/last-success"
mv "${scratch}/last-success" "${destination}/last-success"
