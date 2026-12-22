"""
Group voting router - poll creation, voting, and winner auto-pick.
"""

from datetime import datetime
from typing import List

from bson import ObjectId
from bson.errors import InvalidId
from fastapi import APIRouter, Depends, HTTPException, status

from backend.dependencies.auth import get_current_user
from backend.models.group_vote import GroupVote, VoteOption
from backend.models.participant import Participant, ParticipantRole
from backend.models.trip import Trip
from backend.models.user import User
from backend.schemas.group_vote import (
    AutoPickTripWinnersResponse,
    AutoPickWinnerResponse,
    CastGroupVoteRequest,
    CreateGroupVoteRequest,
    GroupVoteOptionResponse,
    GroupVoteResponse,
)
from backend.utils.logging_config import logger

router = APIRouter()


async def _get_trip_with_access(trip_id: str, current_user: User) -> Trip:
    """Fetch trip and validate owner/accepted participant access."""
    try:
        trip = await Trip.get(ObjectId(trip_id))
    except InvalidId:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid trip ID format",
        )

    if not trip:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Trip not found",
        )

    user_id = str(current_user.id)
    if trip.owner_id == user_id:
        return trip

    participant = await Participant.find_one(
        {
            "trip_id": str(trip.id),
            "user_id": user_id,
            "status": "accepted",
        }
    )

    if not participant:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to access this trip",
        )

    return trip


async def _can_manage_polls(trip: Trip, current_user: User) -> bool:
    """Owner or accepted admin can create/auto-pick polls."""
    user_id = str(current_user.id)
    if trip.owner_id == user_id:
        return True

    participant = await Participant.find_one(
        {
            "trip_id": str(trip.id),
            "user_id": user_id,
            "status": "accepted",
            "role": {"$in": [ParticipantRole.ADMIN.value, ParticipantRole.OWNER.value]},
        }
    )
    return participant is not None


def _serialize_poll(poll: GroupVote, user_id: str) -> GroupVoteResponse:
    """Convert poll document to API response with current user's vote."""
    options = [
        GroupVoteOptionResponse(
            option_id=option.option_id,
            label=option.label,
            vote_count=len(option.voter_ids),
        )
        for option in poll.options
    ]

    return GroupVoteResponse(
        id=str(poll.id),
        trip_id=poll.trip_id,
        title=poll.title,
        category=poll.category,
        is_closed=poll.is_closed,
        winner_option_id=poll.winner_option_id,
        winner_label=poll.winner_label,
        created_by_email=poll.created_by_email,
        created_at=poll.created_at.isoformat() if poll.created_at else datetime.utcnow().isoformat(),
        updated_at=poll.updated_at.isoformat() if poll.updated_at else datetime.utcnow().isoformat(),
        total_votes=poll.total_votes(),
        user_vote_option_id=poll.current_vote_for_user(user_id),
        options=options,
    )


@router.post("/trips/{trip_id}/polls", response_model=GroupVoteResponse, status_code=status.HTTP_201_CREATED)
async def create_poll(
    trip_id: str,
    payload: CreateGroupVoteRequest,
    current_user: User = Depends(get_current_user),
):
    """Create a poll for destination/activity/date voting."""
    trip = await _get_trip_with_access(trip_id, current_user)
    if not await _can_manage_polls(trip, current_user):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only trip owner/admin can create polls",
        )

    title = payload.title or f"Vote on {payload.category.value}"
    poll = GroupVote(
        trip_id=str(trip.id),
        title=title,
        category=payload.category,
        options=[VoteOption(label=option) for option in payload.options],
        created_by_user_id=str(current_user.id),
        created_by_email=current_user.email,
    )
    await poll.insert()

    logger.info(f"[GROUP_VOTE] Created poll {poll.id} for trip {trip_id} by {current_user.email}")
    return _serialize_poll(poll, str(current_user.id))


@router.get("/trips/{trip_id}/polls", response_model=List[GroupVoteResponse])
async def list_polls(
    trip_id: str,
    current_user: User = Depends(get_current_user),
):
    """List all polls for a trip."""
    await _get_trip_with_access(trip_id, current_user)

    polls = await GroupVote.find({"trip_id": trip_id}).sort("-created_at").to_list()
    return [_serialize_poll(poll, str(current_user.id)) for poll in polls]


@router.post("/polls/{poll_id}/vote", response_model=GroupVoteResponse)
async def cast_vote(
    poll_id: str,
    payload: CastGroupVoteRequest,
    current_user: User = Depends(get_current_user),
):
    """Cast or update a participant vote for one poll option."""
    try:
        poll = await GroupVote.get(ObjectId(poll_id))
    except InvalidId:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid poll ID format",
        )

    if not poll:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Poll not found",
        )

    await _get_trip_with_access(poll.trip_id, current_user)

    if poll.is_closed:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Poll is closed",
        )

    if not any(option.option_id == payload.option_id for option in poll.options):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid option_id")

    # Atomic updates: saving the whole document would drop votes cast by others at the same moment.
    user_id = str(current_user.id)
    collection = GroupVote.get_motor_collection()
    await collection.update_one({"_id": poll.id}, {"$pull": {"options.$[].voter_ids": user_id}})
    await collection.update_one(
        {"_id": poll.id},
        {"$addToSet": {"options.$[chosen].voter_ids": user_id}, "$set": {"updated_at": datetime.utcnow()}},
        array_filters=[{"chosen.option_id": payload.option_id}],
    )
    poll = await GroupVote.get(poll.id)
    logger.info(f"[GROUP_VOTE] Vote cast by {current_user.email} on poll {poll_id}")
    return _serialize_poll(poll, str(current_user.id))


@router.post("/polls/{poll_id}/auto-pick", response_model=AutoPickWinnerResponse)
async def auto_pick_poll_winner(
    poll_id: str,
    current_user: User = Depends(get_current_user),
):
    """Auto-pick the poll winner based on current votes and close poll."""
    try:
        poll = await GroupVote.get(ObjectId(poll_id))
    except InvalidId:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid poll ID format",
        )

    if not poll:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Poll not found",
        )

    trip = await _get_trip_with_access(poll.trip_id, current_user)
    if not await _can_manage_polls(trip, current_user):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only trip owner/admin can auto-pick winners",
        )

    try:
        result = poll.auto_pick_winner()
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))
    await poll.save()

    logger.info(f"[GROUP_VOTE] Auto-picked winner for poll {poll_id} by {current_user.email}")
    return AutoPickWinnerResponse(
        poll_id=str(poll.id),
        category=poll.category,
        winner_option_id=result["winner_option_id"],
        winner_label=result["winner_label"],
        winner_vote_count=result["winner_vote_count"],
        is_tie=result["is_tie"],
        tied_option_ids=result["tied_option_ids"],
    )


@router.post("/trips/{trip_id}/auto-pick-winners", response_model=AutoPickTripWinnersResponse)
async def auto_pick_trip_winners(
    trip_id: str,
    current_user: User = Depends(get_current_user),
):
    """Auto-pick winners for all open polls in a trip."""
    trip = await _get_trip_with_access(trip_id, current_user)
    if not await _can_manage_polls(trip, current_user):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only trip owner/admin can auto-pick winners",
        )

    polls = await GroupVote.find({"trip_id": trip_id, "is_closed": False}).to_list()
    winners = []
    skipped = 0

    for poll in polls:
        try:
            result = poll.auto_pick_winner()
        except ValueError:
            skipped += 1  # no votes yet, or a tie: leave it open
            continue
        await poll.save()
        winners.append(
            AutoPickWinnerResponse(
                poll_id=str(poll.id),
                category=poll.category,
                winner_option_id=result["winner_option_id"],
                winner_label=result["winner_label"],
                winner_vote_count=result["winner_vote_count"],
                is_tie=result["is_tie"],
                tied_option_ids=result["tied_option_ids"],
            )
        )

    logger.info(f"[GROUP_VOTE] Auto-picked {len(winners)} winners for trip {trip_id} by {current_user.email}")
    return AutoPickTripWinnersResponse(
        trip_id=trip_id,
        processed_polls=len(winners),
        winners=winners,
        skipped=skipped,
    )


async def _managed_poll(poll_id: str, current_user: User) -> GroupVote:
    try:
        poll = await GroupVote.get(ObjectId(poll_id))
    except InvalidId:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid poll ID format")
    if not poll:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Poll not found")
    trip = await _get_trip_with_access(poll.trip_id, current_user)
    if not await _can_manage_polls(trip, current_user) and poll.created_by_user_id != str(current_user.id):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Only the trip owner or the poll's creator can change it")
    return poll


@router.post("/polls/{poll_id}/reopen", response_model=GroupVoteResponse)
async def reopen_poll(poll_id: str, current_user: User = Depends(get_current_user)):
    """Open a closed poll again so people can keep voting; its winner is cleared."""
    poll = await _managed_poll(poll_id, current_user)
    poll.is_closed = False
    poll.winner_option_id = None
    poll.winner_label = None
    poll.auto_picked_at = None
    poll.updated_at = datetime.utcnow()
    await poll.save()
    logger.info(f"[GROUP_VOTE] Reopened poll {poll_id} by {current_user.email}")
    return _serialize_poll(poll, str(current_user.id))


@router.delete("/polls/{poll_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_poll(poll_id: str, current_user: User = Depends(get_current_user)):
    poll = await _managed_poll(poll_id, current_user)
    await poll.delete()
    logger.info(f"[GROUP_VOTE] Deleted poll {poll_id} by {current_user.email}")


@router.get("/trips/{trip_id}/winners")
async def get_trip_winners(
    trip_id: str,
    current_user: User = Depends(get_current_user),
):
    """Get latest winner by category for destination/activity/date decisions."""
    await _get_trip_with_access(trip_id, current_user)

    polls = await GroupVote.find({"trip_id": trip_id, "is_closed": True}).sort("-auto_picked_at").to_list()

    winners_by_category = {}
    for poll in polls:
        if poll.category in winners_by_category:
            continue
        winners_by_category[poll.category] = {
            "poll_id": str(poll.id),
            "title": poll.title,
            "winner_option_id": poll.winner_option_id,
            "winner_label": poll.winner_label,
            "auto_picked_at": poll.auto_picked_at.isoformat() if poll.auto_picked_at else None,
        }

    return {
        "trip_id": trip_id,
        "winners": winners_by_category,
    }
