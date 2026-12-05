from collections.abc import Collection
from typing import Annotated
from uuid import UUID

from fastapi import Query

from utag_api.errors import ApiError

CsvFields = Annotated[str | None, Query(max_length=512)]
CsvIds = Annotated[list[UUID] | None, Query(max_length=100)]


def export_fields(requested: str | None, available: Collection[str]) -> list[str]:
    if requested is None:
        return list(available)
    selected = {field.strip() for field in requested.split(",")}
    if not selected.issubset(available):
        raise ApiError(422, "invalid_export_fields", "Choose at least one available export field")
    return [field for field in available if field in selected]


def csv_safe(value: object) -> object:
    if isinstance(value, str) and (
        value.startswith(("\t", "\r", "\n")) or value.lstrip().startswith(("=", "+", "-", "@"))
    ):
        return f"'{value}"
    return value
