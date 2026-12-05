import json
import smtplib
import ssl
from email.headerregistry import Address
from email.message import EmailMessage
from uuid import UUID

from cryptography.fernet import InvalidToken
from pydantic import SecretStr
from sqlalchemy.ext.asyncio import AsyncSession

from utag_api.config import Settings, get_settings
from utag_api.errors import ApiError
from utag_api.models import EmailConfiguration
from utag_api.security import decrypt_text

EMAIL_CONFIGURATION_ID = UUID(int=1)


async def load_email_settings(db: AsyncSession, settings: Settings | None = None) -> Settings:
    deployment = settings or get_settings()
    saved = await db.get(EmailConfiguration, EMAIL_CONFIGURATION_ID, populate_existing=True)
    if saved is None:
        return deployment

    overrides: dict[str, object] = {
        "smtp_from_email": str(Address(saved.sender_name, addr_spec=saved.sender_email)),
    }
    if saved.credentials_encrypted:
        try:
            username, password = json.loads(decrypt_text(saved.credentials_encrypted) or "[]")
        except (InvalidToken, ValueError, TypeError):
            # An unavailable encryption key disables delivery until credentials are replaced.
            overrides.update(smtp_username=None, smtp_password=None)
        else:
            overrides.update(smtp_username=username, smtp_password=SecretStr(password))
    return deployment.model_copy(update=overrides)


def send_smtp_message(message: EmailMessage, settings: Settings, *, timeout: int = 30) -> None:
    if not settings.smtp_host:
        raise RuntimeError("SMTP is not configured")
    message["From"] = settings.smtp_from_email
    try:
        with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=timeout) as client:
            if settings.smtp_use_tls:
                client.starttls(context=ssl.create_default_context())
            if settings.smtp_username and settings.smtp_password:
                client.login(settings.smtp_username, settings.smtp_password.get_secret_value())
            client.send_message(message)
    except smtplib.SMTPException:
        raise smtplib.SMTPException("The SMTP relay did not accept the message") from None


def email_delivery_enabled(settings: Settings | None = None) -> bool:
    cfg = settings or get_settings()
    # Host alone is not enough — require credentials so a placeholder SMTP_HOST
    # in production config does not pretend mail can be sent.
    if not cfg.smtp_host:
        return False
    username = (cfg.smtp_username or "").strip()
    password = cfg.smtp_password.get_secret_value().strip() if cfg.smtp_password else ""
    return bool(username and password)


def sms_delivery_enabled(settings: Settings | None = None) -> bool:
    # Reserved for a future SMS provider. Always off until configured.
    _ = settings or get_settings()
    return False


def delivery_available(settings: Settings | None = None) -> bool:
    cfg = settings or get_settings()
    return email_delivery_enabled(cfg) or sms_delivery_enabled(cfg)


def public_capabilities(settings: Settings | None = None) -> dict[str, bool]:
    cfg = settings or get_settings()
    return {
        "email_delivery": email_delivery_enabled(cfg),
        "sms_delivery": sms_delivery_enabled(cfg),
    }


def require_email_delivery(settings: Settings | None = None) -> None:
    if not email_delivery_enabled(settings):
        raise ApiError(
            503,
            "email_delivery_disabled",
            "Email delivery is not configured. Configure SMTP before using this action.",
        )
