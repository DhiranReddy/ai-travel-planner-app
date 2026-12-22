"""
Schemas for group voting feature.
"""

import re

from typing import List, Optional

from pydantic import BaseModel, Field, field_validator, model_validator

from backend.models.group_vote import VoteCategory


_DATEISH = re.compile(
    r"\d|\b(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\b|\b(mon|tue|wed|thu|fri|sat|sun)[a-z]*\b"
    r"|\b(weekend|week|today|tomorrow|tonight|morning|afternoon|evening|night|spring|summer|autumn|fall|winter|christmas|new year|easter|diwali|eid|holiday)\b",
    re.I,
)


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

    @model_validator(mode="after")
    def date_options_look_like_dates(self):
        # A date poll whose options are "Puppet show" can't steer the plan's dates.
        if self.category == "date":
            bad = [o for o in self.options if not _DATEISH.search(o)]
            if bad:
                raise ValueError(f"Date options need a date, like “18–20 Dec” or “first weekend of March”. “{bad[0]}” isn't one.")
        return self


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
    # Open polls left open because nobody voted or the vote is tied.
    skipped: int = 0
