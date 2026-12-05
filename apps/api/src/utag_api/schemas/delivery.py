from typing import Annotated

from pydantic import EmailStr, Field, SecretStr, StringConstraints

from utag_api.schemas.common import ApiModel


class EmailConfigurationUpdate(ApiModel):
    sender_email: EmailStr = Field(max_length=254)
    sender_name: Annotated[str, StringConstraints(strip_whitespace=True, max_length=120)] = ""
    username: SecretStr | None = Field(default=None, min_length=1, max_length=320)
    password: SecretStr | None = Field(default=None, min_length=1, max_length=1024)


class EmailConfigurationView(ApiModel):
    sender_email: str
    sender_name: str
    relay_host: str | None
    relay_port: int
    relay_ready: bool
    configured: bool
    test_recipient: str | None
