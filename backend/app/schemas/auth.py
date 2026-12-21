"""Auth schemas."""

from __future__ import annotations

from pydantic import BaseModel, Field


class LoginRequest(BaseModel):
    login_id: str = Field(min_length=1, max_length=64)
    password: str = Field(min_length=1, max_length=256)


class ChangePasswordRequest(BaseModel):
    current_password: str
    new_password: str = Field(min_length=8, max_length=256)


class UserResponse(BaseModel):
    id: int
    login_id: str
    is_admin: bool
    is_active: bool

    model_config = {"from_attributes": True}