from datetime import UTC, date, datetime, time, timedelta

from httpx import AsyncClient
from sqlalchemy import select

from utag_api.database import new_id
from utag_api.models import Document, Event, FeatureFlag, Role, User, UserRole
from utag_api.security import hash_password

MEMBER_EMAIL = "kofi.member@example.edu.gh"


async def seed_role_account(session_factory, email: str, role_key: str) -> None:  # type: ignore[no-untyped-def]
    async with session_factory() as session:
        role = await session.scalar(select(Role).where(Role.key == role_key))
        assert role is not None
        user = User(
            id=new_id(),
            email=email,
            password_hash=hash_password("StrongPassword123"),
            status="active",
            email_verified=True,
            other_name="Kofi",
            surname="Boateng",
        )
        session.add(user)
        await session.flush()
        session.add(
            UserRole(
                id=new_id(),
                user_id=user.id,
                role_id=role.id,
                assigned_by_id=user.id,
                assigned_at=datetime.now(UTC),
            )
        )
        await session.commit()


async def seed_overview_records(session_factory) -> None:  # type: ignore[no-untyped-def]
    async with session_factory() as session:
        session.add_all(
            [
                Event(
                    id=new_id(),
                    slug="published-congregation",
                    title="Published congregation",
                    start_date=date.today() + timedelta(days=3),
                    status="upcoming",
                    publication_status="published",
                    published_at=datetime.now(UTC),
                ),
                Event(
                    id=new_id(),
                    slug="unpublished-negotiation",
                    title="Unpublished negotiation briefing",
                    start_date=date.today() + timedelta(days=4),
                    status="upcoming",
                    publication_status="draft",
                ),
                Document(
                    id=new_id(),
                    public_id="UTAG-RESTRICTED",
                    title="Administrator only memorandum",
                    audiences=[{"type": "role", "value": "administrator"}],
                ),
            ]
        )
        await session.commit()


async def login(client: AsyncClient, email: str) -> None:
    response = await client.post(
        "/api/v1/auth/login", json={"email": email, "password": "StrongPassword123"}
    )
    assert response.status_code == 200


async def test_event_agenda_includes_ongoing_events_and_sorts_upcoming(
    client: AsyncClient, session_factory
) -> None:  # type: ignore[no-untyped-def]
    today = datetime.now(UTC).date()
    async with session_factory() as session:
        for slug, offset, end_offset, hour in (
            ("agenda-past", -2, -1, 15),
            ("agenda-ongoing", -1, 1, 10),
            ("agenda-later", 3, None, 15),
            ("agenda-earlier", 3, None, 9),
        ):
            session.add(
                Event(
                    id=new_id(),
                    slug=slug,
                    title=slug,
                    start_date=today + timedelta(days=offset),
                    end_date=today + timedelta(days=end_offset) if end_offset is not None else None,
                    start_time=time(hour),
                    publication_status="published",
                )
            )
        await session.commit()
    await login(client, "admin@example.edu.gh")

    for period, expected in (
        ("upcoming", ["agenda-ongoing", "agenda-earlier", "agenda-later"]),
        ("past", ["agenda-past"]),
        ("all", ["agenda-later", "agenda-earlier", "agenda-ongoing", "agenda-past"]),
    ):
        response = await client.get("/api/v1/events", params={"period": period, "q": "agenda-"})
        assert response.status_code == 200, response.text
        assert [item["slug"] for item in response.json()["items"]] == expected


async def test_event_detail_reports_management_fields_without_credentials(
    client: AsyncClient, session_factory
) -> None:  # type: ignore[no-untyped-def]
    await seed_role_account(session_factory, MEMBER_EMAIL, "member")
    event_id = new_id()
    slug = "online-planning-session"
    async with session_factory() as session:
        session.add(
            Event(
                id=event_id,
                slug=slug,
                title="Online planning session",
                start_date=date.today() + timedelta(days=1),
                publication_status="published",
                published_at=datetime.now(UTC),
                is_online=True,
                expected_participants=0,
                online_link_encrypted=b"stored-test-value",
            )
        )
        await session.commit()

    await login(client, "admin@example.edu.gh")
    response = await client.get(f"/api/v1/events/{event_id}")
    assert response.status_code == 200
    detail = response.json()
    assert detail["expected_participants"] == 0
    assert detail["online_link_configured"] is True
    assert detail["access_code_configured"] is False
    assert {
        "online_link", "access_code", "online_link_encrypted", "access_code_encrypted"
    }.isdisjoint(detail)

    await login(client, MEMBER_EMAIL)
    response = await client.get(f"/api/v1/events/{event_id}")
    assert response.status_code == 200
    for field in ("expected_participants", "online_link_configured", "access_code_configured"):
        assert response.json()[field] is None
    assert (await client.get(f"/api/v1/events/{event_id}/access")).status_code == 403

    response = await client.get(f"/api/v1/public/events/{slug}")
    assert response.status_code == 200
    assert {
        "expected_participants", "online_link_configured", "access_code_configured"
    }.isdisjoint(response.json())


async def test_overview_scopes_privileged_blocks_to_permitted_roles(
    client: AsyncClient, session_factory
) -> None:  # type: ignore[no-untyped-def]
    await seed_role_account(session_factory, MEMBER_EMAIL, "member")
    await seed_overview_records(session_factory)

    await login(client, "admin@example.edu.gh")
    administrator = (await client.get("/api/v1/dashboard/overview")).json()

    assert {"activity", "members", "documents"} <= set(administrator["sections"])
    assert [metric["key"] for metric in administrator["metrics"]] == [
        "members",
        "documents",
        "events",
        "unread",
    ]
    assert "pulse" not in administrator["sections"]
    assert administrator["pulse"] == []
    assert {event["title"] for event in administrator["upcoming_events"]} == {
        "Published congregation",
        "Unpublished negotiation briefing",
    }

    await login(client, MEMBER_EMAIL)
    member = (await client.get("/api/v1/dashboard/overview")).json()

    assert "activity" not in member["sections"]
    assert "pulse" not in member["sections"]
    assert "members" not in member["sections"]
    assert member["recent_activity"] == []
    assert member["pulse"] == []
    assert member["executive_appointment"] is None
    # A member must never learn about unpublished events from the overview.
    assert [event["title"] for event in member["upcoming_events"]] == ["Published congregation"]

    metrics = {metric["key"]: metric for metric in member["metrics"]}
    assert "members" not in metrics
    assert metrics["events"]["value"] == 1
    # The memorandum is restricted to administrators, so it must not be counted.
    assert metrics["documents"]["label"] == "Available documents"
    assert metrics["documents"]["value"] == 0


async def test_retired_analytics_is_unavailable_with_legacy_pulse_settings(
    client: AsyncClient, session_factory
) -> None:  # type: ignore[no-untyped-def]
    async with session_factory() as session:
        session.add(
            FeatureFlag(
                id=new_id(),
                key="association-pulse",
                description="Dashboard activity chart",
                enabled=True,
            )
        )
        await session.commit()

    await login(client, "admin@example.edu.gh")
    assert (await client.get("/api/v1/dashboard/analytics")).status_code == 404
    overview = (await client.get("/api/v1/dashboard/overview")).json()
    assert "pulse" not in overview["sections"]
    assert overview["pulse"] == []
    flags = (await client.get("/api/v1/admin/feature-flags")).json()
    assert all(flag["key"] != "association-pulse" for flag in flags)
    features = (await client.get("/api/v1/public/features")).json()
    assert "association-pulse" not in features
