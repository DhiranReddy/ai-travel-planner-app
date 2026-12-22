"""
Group voting models for trip decisions.
"""

from datetime import datetime
from enum import Enum
from typing import List, Optional
from uuid import uuid4

from beanie import Document
from pydantic import BaseModel, Field


class VoteCategory(str, Enum):
    """Supported vote categories for trip group decisions."""

    DESTINATION = "destination"
    ACTIVITY = "activity"
    DATE = "date"


class VoteOption(BaseModel):
    """A single option in a poll."""

    option_id: str = Field(default_factory=lambda: str(uuid4()))
    label: str
    voter_ids: List[str] = Field(default_factory=list)


class GroupVote(Document):
    """Trip poll document containing options and votes."""

    trip_id: str
    title: str
    category: VoteCategory
    options: List[VoteOption]

    created_by_user_id: str
    created_by_email: str

    is_closed: bool = False
    winner_option_id: Optional[str] = None
    winner_label: Optional[str] = None
    auto_picked_at: Optional[datetime] = None

    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)

    class Settings:
        name = "group_votes"

    def cast_vote(self, user_id: str, option_id: str) -> None:
        """Cast or update a single-choice vote for a poll."""
        found_option = False

        for option in self.options:
            if user_id in option.voter_ids:
                option.voter_ids.remove(user_id)

            if option.option_id == option_id:
                found_option = True
                if user_id not in option.voter_ids:
                    option.voter_ids.append(user_id)

        if not found_option:
            raise ValueError("Invalid option_id")

        self.updated_at = datetime.utcnow()

    def current_vote_for_user(self, user_id: str) -> Optional[str]:
        """Return the option_id voted by this user, if any."""
        for option in self.options:
            if user_id in option.voter_ids:
                return option.option_id
        return None

    def total_votes(self) -> int:
        """Total number of votes across options (single-choice votes)."""
        return sum(len(option.voter_ids) for option in self.options)

    def auto_pick_winner(self) -> dict:
        """Pick winner based on highest vote count and close the poll."""
        if not self.options:
            raise ValueError("Poll has no options")

        option_vote_counts = [len(option.voter_ids) for option in self.options]
        max_votes = max(option_vote_counts)
        tied = [option for option in self.options if len(option.voter_ids) == max_votes]

        # A winner needs votes, and a clear lead: the poll stays open otherwise.
        if max_votes == 0:
            raise ValueError("Nobody has voted yet, so there's no winner to pick.")
        if len(tied) > 1:
            names = " and ".join(o.label for o in tied[:3])
            raise ValueError(f"It's a tie between {names}. Ask someone else to vote, then pick again.")

        winner = tied[0]
        self.winner_option_id = winner.option_id
        self.winner_label = winner.label
        self.is_closed = True
        self.auto_picked_at = datetime.utcnow()
        self.updated_at = datetime.utcnow()

        return {
            "winner_option_id": winner.option_id,
            "winner_label": winner.label,
            "winner_vote_count": max_votes,
            "is_tie": len(tied) > 1,
            "tied_option_ids": [option.option_id for option in tied],
        }
