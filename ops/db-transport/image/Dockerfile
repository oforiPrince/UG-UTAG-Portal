FROM alpine:3.23@sha256:fd791d74b68913cbb027c6546007b3f0d3bc45125f797758156952bc2d6daf40

ARG TRANSPORT_UID
ARG TRANSPORT_GID

RUN apk add --no-cache openssh-client socat \
    && addgroup -g "${TRANSPORT_GID}" utagtransport \
    && adduser -D -H -h /tmp -u "${TRANSPORT_UID}" -G utagtransport utagtransport

USER utagtransport:utagtransport

ENTRYPOINT ["socat", "TCP-LISTEN:5432,reuseaddr,fork", "EXEC:/usr/bin/ssh -T -F /run/utag-db-ssh/config utagdb2"]
