"""
Schemas for group voting feature.
"""

from typing import List, Optional

from pydantic import BaseModel, Field, field_validator

from backend.models.group_vote import VoteCategory


class CreateGroupVoteRequest(BaseModel):
    """Create a new group poll for a trip."""

    title: Optional[str] = Field(default=None, min_length=3, max_length=120)
    category: VoteCategory
    options: List[str] = Field(..., min_length=2, max_length=20)

    @field_validator("options")
    @classmethod
    def validate_options(cls, options: List[str]) -> List[str]:
        cleaned = []
        seen = set()

        for raw in options:
            label = raw.strip()
            if len(label) < 2:
                raise ValueError("Each option must be at least 2 characters")
            normalized = label.lower()
            if normalized in seen:
                continue
            seen.add(normalized)
            cleaned.append(label)

        if len(cleaned) < 2:
            raise ValueError("At least 2 unique options are required")

        return cleaned


class CastGroupVoteRequest(BaseModel):
    """Cast a vote for an option in a poll."""

    option_id: str = Field(..., min_length=1)


class GroupVoteOptionResponse(BaseModel):
    option_id: str
    label: str
    vote_count: int


class GroupVoteResponse(BaseModel):
    id: str
    trip_id: str
    title: str
    category: VoteCategory
    is_closed: bool
    winner_option_id: Optional[str] = None
    winner_label: Optional[str] = None
    created_by_email: str
    created_at: str
    updated_at: str
    total_votes: int
    user_vote_option_id: Optional[str] = None
    options: List[GroupVoteOptionResponse]


class AutoPickWinnerResponse(BaseModel):
    poll_id: str
    category: VoteCategory
    winner_option_id: str
    winner_label: str
    winner_vote_count: int
    is_tie: bool
    tied_option_ids: List[str]


class AutoPickTripWinnersResponse(BaseModel):
    trip_id: str
    processed_polls: int
    winners: List[AutoPickWinnerResponse]
