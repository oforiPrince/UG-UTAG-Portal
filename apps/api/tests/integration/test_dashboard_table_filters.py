from datetime import UTC, date, datetime

from httpx import AsyncClient
from sqlalchemy import select

from utag_api.database import new_id
from utag_api.models import AuditEvent, Document, ExecutiveAppointment, Role, User, UserRole
from utag_api.security import hash_password


async def test_table_filters_apply_before_pagination(client: AsyncClient, session_factory) -> None:  # type: ignore[no-untyped-def]
    async with session_factory() as db:
        admin = await db.scalar(select(User).where(User.email == "admin@example.edu.gh"))
        assert admin is not None
        admin.academic_rank = "senior_lecturer"
        admin_id = admin.id
        candidate = User(
            id=new_id(),
            email="candidate@example.edu.gh",
            other_name="Test",
            surname="Candidate",
            academic_rank="lecturer",
            password_hash=hash_password("CandidatePassword123"),
        )
        db.add(candidate)
        await db.flush()
        candidate_id = candidate.id
        roles = await db.scalars(select(Role).where(Role.key.in_(["member", "executive"])))
        db.add_all(
            UserRole(
                id=new_id(), user_id=candidate.id, role_id=role.id, assigned_at=datetime.now(UTC)
            )
            for role in roles
        )
        db.add_all(
            [
                ExecutiveAppointment(
                    id=new_id(),
                    user_id=candidate.id,
                    position="Treasurer",
                    term_number=2,
                    is_acting=True,
                ),
                ExecutiveAppointment(
                    id=new_id(),
                    user_id=candidate.id,
                    position="Secretary",
                    term_number=1,
                    is_acting=False,
                ),
                Document(
                    id=new_id(),
                    public_id="UTAG-TEST-1",
                    title="Held record",
                    document_date=date(2026, 10, 9),
                    legal_hold=True,
                ),
                Document(
                    id=new_id(),
                    public_id="UTAG-TEST-2",
                    title="Later record",
                    category="external",
                    document_date=date(2026, 10, 10),
                    legal_hold=True,
                ),
                AuditEvent(
                    id=new_id(),
                    action="test.denied",
                    resource_type="test",
                    outcome="denied",
                    created_at=datetime(2026, 10, 9, 23, 59, 59, 999999, tzinfo=UTC),
                ),
                AuditEvent(
                    id=new_id(),
                    action="test.later",
                    resource_type="test",
                    outcome="failure",
                    created_at=datetime(2026, 10, 10, tzinfo=UTC),
                ),
            ]
        )
        await db.commit()

    login = await client.post(
        "/api/v1/auth/login",
        json={"email": "admin@example.edu.gh", "password": "StrongPassword123"},
    )
    assert login.status_code == 200
    for path, params, field, expected in [
        (
            "/members",
            {"academic_rank": "Senior Lecturer", "email_verified": "true"},
            "academic_rank",
            "senior_lecturer",
        ),
        ("/executives", {"is_acting": "true", "term_number": 2}, "position", "Treasurer"),
        (
            "/documents",
            {"legal_hold": "true", "dated_through": "2026-10-09"},
            "title",
            "Held record",
        ),
        (
            "/admin/audit",
            {"outcome": "denied", "occurred_from": "2026-10-09", "occurred_through": "2026-10-09"},
            "action",
            "test.denied",
        ),
    ]:
        response = await client.get(f"/api/v1{path}", params={**params, "page_size": 1})
        assert response.status_code == 200
        result = response.json()
        assert result["total"] == 1
        assert result["items"][0][field] == expected

    invalid_term = await client.get("/api/v1/executives", params={"term_number": -1})
    assert invalid_term.status_code == 422

    for path, field, values in [
        ("/members", "academic_rank", ["Senior Lecturer", "Lecturer"]),
        ("/executives", "term_number", ["1", "2"]),
        ("/documents", "category", ["internal", "external"]),
        ("/admin/audit", "outcome", ["denied", "failure"]),
    ]:
        result = await client.get(
            f"/api/v1{path}", params=[(field, value) for value in values] + [("page_size", "1")]
        )
        assert result.status_code == 200
        assert result.json()["total"] == 2
        assert len(result.json()["items"]) == 1

    member_roles = await client.get(
        "/api/v1/members",
        params=[("role", "member"), ("role", "executive"), ("q", "Candidate")],
    )
    assert member_roles.status_code == 200
    assert member_roles.json()["total"] == 1

    selected_members = await client.get(
        "/api/v1/members/exports/csv",
        params=[
            ("ids", str(admin_id)),
            ("ids", str(candidate_id)),
            ("academic_rank", "Senior Lecturer"),
            ("fields", "email"),
        ],
    )
    assert selected_members.status_code == 200
    assert selected_members.text.splitlines() == ["email", "admin@example.edu.gh"]
    appointments = (await client.get("/api/v1/executives")).json()["items"]
    treasurer_id = next(item["id"] for item in appointments if item["position"] == "Treasurer")
    selected_appointments = await client.get(
        "/api/v1/executives/exports/csv",
        params={"ids": treasurer_id, "fields": "position"},
    )
    assert selected_appointments.status_code == 200
    assert selected_appointments.text.splitlines() == ["position", "Treasurer"]
    invalid_id = await client.get("/api/v1/members/exports/csv", params={"ids": "invalid"})
    assert invalid_id.status_code == 422


async def test_restricted_filters_and_document_audiences(
    client: AsyncClient,
    session_factory,  # type: ignore[no-untyped-def]
) -> None:
    async with session_factory() as db:
        role = await db.scalar(select(Role).where(Role.key == "executive"))
        assert role is not None
        reader = User(
            id=new_id(),
            email="reader@example.edu.gh",
            password_hash=hash_password("ReaderPassword123"),
            status="active",
            email_verified=True,
            other_name="Test",
            surname="Reader",
        )
        db.add(reader)
        await db.flush()
        db.add(
            UserRole(id=new_id(), user_id=reader.id, role_id=role.id, assigned_at=datetime.now(UTC))
        )
        db.add_all(
            [
                Document(
                    id=new_id(),
                    public_id="UTAG-OPEN",
                    title="Readable record",
                    document_date=date(2026, 10, 9),
                ),
                Document(
                    id=new_id(),
                    public_id="UTAG-RESTRICTED",
                    title="Administrator record",
                    document_date=date(2026, 10, 9),
                    audiences=[{"type": "role", "value": "administrator"}],
                ),
            ]
        )
        await db.commit()

    login = await client.post(
        "/api/v1/auth/login",
        json={"email": "reader@example.edu.gh", "password": "ReaderPassword123"},
    )
    assert login.status_code == 200
    directory = await client.get("/api/v1/members")
    assert directory.status_code == 200
    export = await client.get("/api/v1/members/exports/csv", params={"ids": str(reader.id)})
    assert export.status_code == 403
    verification = await client.get("/api/v1/members", params={"email_verified": "false"})
    assert verification.status_code == 403
    legal_hold = await client.get("/api/v1/documents", params={"legal_hold": "true"})
    assert legal_hold.status_code == 403
    documents = await client.get(
        "/api/v1/documents", params={"dated_from": "2026-10-09", "page_size": 1}
    )
    assert documents.status_code == 200
    assert documents.json()["total"] == 1
    assert documents.json()["items"][0]["public_id"] == "UTAG-OPEN"
