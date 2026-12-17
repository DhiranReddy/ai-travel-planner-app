from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

import pytest
from bson import ObjectId
from fastapi import HTTPException

from backend.routers import analytics, calendar_export, chatbot, collaboration, expense as expense_router, files as files_router, invitation, itinerary, map_builder, passport, questionnaire, trip as trip_router


@pytest.mark.asyncio
async def test_chat_memory_lookup_is_scoped_to_user_and_trip():
    memory = SimpleNamespace(user_id="user-a", trip_id="trip-a")
    with patch.object(chatbot.ChatMemory, "find_one", new=AsyncMock(return_value=memory)) as find_one:
        result = await chatbot._find_memory("user-a", "trip-a")

    assert result is memory
    find_one.assert_awaited_once_with({"user_id": "user-a", "trip_id": "trip-a"})


@pytest.mark.asyncio
async def test_analytics_loads_only_accepted_trip_participants():
    trip_id = ObjectId()
    trip = SimpleNamespace(id=trip_id, owner_id="owner-id")
    user = SimpleNamespace(id="owner-id", name="Owner")
    participant_query = SimpleNamespace(to_list=AsyncMock(return_value=[]))
    expense_query = SimpleNamespace(to_list=AsyncMock(return_value=[]))

    with patch.object(analytics.Trip, "get", new=AsyncMock(return_value=trip)):
        with patch.object(analytics.Participant, "find", return_value=participant_query) as find_participants:
            with patch.object(analytics.Expense, "find", return_value=expense_query):
                await analytics._load_analytics_context(str(trip_id), user)

    find_participants.assert_called_once_with({
        "trip_id": str(trip_id),
        "status": analytics.ParticipantStatus.ACCEPTED.value,
    })


@pytest.mark.asyncio
async def test_collaborator_presence_requires_trip_membership():
    itinerary_id = ObjectId()
    trip_id = ObjectId()
    itinerary = SimpleNamespace(trip_id=str(trip_id))
    trip = SimpleNamespace(id=trip_id, owner_id="trip-owner")
    user = SimpleNamespace(id="unrelated-user")

    with patch.object(collaboration.Itinerary, "get", new=AsyncMock(return_value=itinerary)):
        with patch.object(collaboration.Trip, "get", new=AsyncMock(return_value=trip)):
            with patch.object(collaboration.Participant, "find_one", new=AsyncMock(return_value=None)):
                with pytest.raises(HTTPException) as denied:
                    await collaboration._require_itinerary_access(str(itinerary_id), user)

    assert denied.value.status_code == 403


@pytest.mark.asyncio
async def test_calendar_trip_access_allows_owner_without_legacy_trip_fields():
    trip_id = ObjectId()
    trip = SimpleNamespace(id=trip_id, owner_id="owner-id", destinations=["Oslo"])
    user = SimpleNamespace(id="owner-id", email="owner@example.test")

    with patch.object(calendar_export.Trip, "get", new=AsyncMock(return_value=trip)):
        authorized = await calendar_export._get_authorized_trip(str(trip_id), user)

    assert authorized is trip


@pytest.mark.asyncio
async def test_calendar_trip_access_rejects_unrelated_user():
    trip_id = ObjectId()
    trip = SimpleNamespace(id=trip_id, owner_id="trip-owner")
    user = SimpleNamespace(id="unrelated-user")

    with patch.object(calendar_export.Trip, "get", new=AsyncMock(return_value=trip)):
        with patch.object(calendar_export.Participant, "find_one", new=AsyncMock(return_value=None)):
            with pytest.raises(HTTPException) as denied:
                await calendar_export._get_authorized_trip(str(trip_id), user)

    assert denied.value.status_code == 403


@pytest.mark.asyncio
async def test_questionnaire_with_deleted_trip_fails_closed():
    questionnaire_doc = SimpleNamespace(trip_id=str(ObjectId()))
    user = SimpleNamespace(id="user-id")

    with patch.object(questionnaire.Trip, "get", new=AsyncMock(return_value=None)):
        with pytest.raises(HTTPException) as denied:
            await questionnaire._require_questionnaire_owner(questionnaire_doc, user)

    assert denied.value.status_code == 404


@pytest.mark.asyncio
async def test_questionnaire_submission_rejects_non_member():
    q_id = ObjectId()
    trip_id = ObjectId()
    q_doc = SimpleNamespace(id=q_id, trip_id=str(trip_id), is_active=True)
    trip = SimpleNamespace(id=trip_id, owner_id="trip-owner")
    user = SimpleNamespace(id="unrelated-user")
    payload = SimpleNamespace(questionnaire_id=str(q_id), participant_id=None, answers={"q1": "A"})

    with patch.object(questionnaire.Questionnaire, "get", new=AsyncMock(return_value=q_doc)):
        with patch.object(questionnaire.Trip, "get", new=AsyncMock(return_value=trip)):
            with patch.object(questionnaire.Participant, "find_one", new=AsyncMock(return_value=None)):
                with pytest.raises(HTTPException) as denied:
                    await questionnaire.submit_questionnaire_response(payload, user)

    assert denied.value.status_code == 403


@pytest.mark.asyncio
async def test_closed_questionnaire_rejects_new_response():
    q_id = ObjectId()
    q_doc = SimpleNamespace(id=q_id, trip_id=str(ObjectId()), is_active=False)
    user = SimpleNamespace(id="owner-id")
    payload = SimpleNamespace(questionnaire_id=str(q_id), participant_id=None, answers={"q1": "A"})

    with patch.object(questionnaire.Questionnaire, "get", new=AsyncMock(return_value=q_doc)):
        with pytest.raises(HTTPException) as denied:
            await questionnaire.submit_questionnaire_response(payload, user)

    assert denied.value.status_code == 409


@pytest.mark.asyncio
async def test_questionnaire_response_update_rejects_non_member():
    response_id = ObjectId()
    q_id = ObjectId()
    trip_id = ObjectId()
    response = SimpleNamespace(id=response_id, questionnaire_id=str(q_id))
    q_doc = SimpleNamespace(id=q_id, trip_id=str(trip_id), is_active=True)
    trip = SimpleNamespace(id=trip_id, owner_id="trip-owner")
    user = SimpleNamespace(id="unrelated-user")
    payload = SimpleNamespace(answers={"q1": "Changed"})

    with patch.object(questionnaire.QuestionnaireResponseModel, "get", new=AsyncMock(return_value=response)):
        with patch.object(questionnaire.Questionnaire, "get", new=AsyncMock(return_value=q_doc)):
            with patch.object(questionnaire.Trip, "get", new=AsyncMock(return_value=trip)):
                with patch.object(questionnaire.Participant, "find_one", new=AsyncMock(return_value=None)):
                    with pytest.raises(HTTPException) as denied:
                        await questionnaire.update_questionnaire_response(str(response_id), payload, user)

    assert denied.value.status_code == 403


@pytest.mark.asyncio
async def test_member_cannot_edit_another_members_answers():
    q_id, trip_id = ObjectId(), ObjectId()
    response = SimpleNamespace(id=ObjectId(), questionnaire_id=str(q_id), participant_id="someone-else")
    q_doc = SimpleNamespace(id=q_id, trip_id=str(trip_id), is_active=True)
    trip = SimpleNamespace(id=trip_id, owner_id="trip-owner")
    member = SimpleNamespace(id=ObjectId())

    with patch.object(questionnaire.QuestionnaireResponseModel, "get", new=AsyncMock(return_value=response)):
        with patch.object(questionnaire.Questionnaire, "get", new=AsyncMock(return_value=q_doc)):
            with patch.object(questionnaire.Trip, "get", new=AsyncMock(return_value=trip)):
                with patch.object(questionnaire.Participant, "find_one", new=AsyncMock(return_value=member)):
                    with pytest.raises(HTTPException) as denied:
                        await questionnaire.update_questionnaire_response(
                            str(response.id), SimpleNamespace(answers={"q1": "x"}), SimpleNamespace(id="member-user")
                        )

    assert denied.value.status_code == 403


@pytest.mark.asyncio
async def test_itinerary_trip_access_rejects_unrelated_user():
    trip_id = ObjectId()
    trip = SimpleNamespace(id=trip_id, owner_id="trip-owner")
    user = SimpleNamespace(id="unrelated-user")

    with patch.object(itinerary.Trip, "get", new=AsyncMock(return_value=trip)):
        with patch.object(itinerary.Participant, "find_one", new=AsyncMock(return_value=None)):
            with pytest.raises(HTTPException) as denied:
                await itinerary._get_trip_with_access(str(trip_id), user)

    assert denied.value.status_code == 403


@pytest.mark.asyncio
async def test_itinerary_generation_requires_owner_even_for_collaborator():
    trip_id = ObjectId()
    trip = SimpleNamespace(id=trip_id, owner_id="trip-owner")
    user = SimpleNamespace(id="accepted-collaborator")

    with patch.object(itinerary.Trip, "get", new=AsyncMock(return_value=trip)):
        with pytest.raises(HTTPException) as denied:
            await itinerary._get_trip_with_access(str(trip_id), user, owner_only=True)

    assert denied.value.status_code == 403


def test_participant_creation_rejects_owner_role_escalation():
    from pydantic import ValidationError
    from backend.schemas.participant import CreateParticipantRequest

    with pytest.raises(ValidationError):
        CreateParticipantRequest(
            name="Intruder",
            email="intruder@example.test",
            trip_id=str(ObjectId()),
            role="owner",
        )


def test_expense_mutation_requires_creator_or_owner():
    expense = SimpleNamespace(created_by="expense-creator")
    trip = SimpleNamespace(owner_id="trip-owner")
    unrelated = SimpleNamespace(id="other-user")

    with pytest.raises(HTTPException) as denied:
        expense_router._require_expense_manager(expense, trip, unrelated)

    assert denied.value.status_code == 403


@pytest.mark.asyncio
async def test_expense_cannot_reference_participant_from_another_trip():
    trip = SimpleNamespace(id=ObjectId(), owner_id="owner-id")
    split = SimpleNamespace(participant_id="foreign-participant")

    with patch.object(expense_router.Participant, "find", return_value=AsyncMock(to_list=AsyncMock(return_value=[]))):
        with pytest.raises(HTTPException) as denied:
            await expense_router._validate_expense_references(trip, "owner-id", [split], None)

    assert denied.value.status_code == 400


@pytest.mark.asyncio
async def test_file_trip_access_denies_non_member():
    trip_id = ObjectId()
    trip = SimpleNamespace(id=trip_id, owner_id="trip-owner")
    user = SimpleNamespace(id="unrelated-user")

    with patch.object(files_router.Trip, "get", new=AsyncMock(return_value=trip)):
        with patch.object(files_router.Participant, "find_one", new=AsyncMock(return_value=None)):
            with pytest.raises(HTTPException) as denied:
                await files_router._get_trip_with_file_access(str(trip_id), user)

    assert denied.value.status_code == 403


@pytest.mark.asyncio
async def test_passport_stamp_trip_access_denies_non_member():
    trip_id = ObjectId()
    trip = SimpleNamespace(id=trip_id, owner_id="trip-owner")
    user = SimpleNamespace(id="unrelated-user")

    with patch.object(passport.Trip, "get", new=AsyncMock(return_value=trip)):
        with patch.object(passport.Participant, "find_one", new=AsyncMock(return_value=None)):
            with pytest.raises(HTTPException) as denied:
                await passport._require_trip_access(str(trip_id), user)

    assert denied.value.status_code == 403


@pytest.mark.asyncio
async def test_shared_passport_requires_capability_token_and_removes_private_ids():
    stamp = SimpleNamespace(to_dict=lambda: {
        "id": "stamp-id", "user_id": "private-user", "trip_id": "private-trip",
        "file_id": "private-file", "latitude": 12.3, "longitude": 45.6,
        "location_name": "Sample City", "country": "Exampleland",
        "image_url": "/passport/stamps/stamp-id/image",
    })
    query = SimpleNamespace(
        sort=lambda *_args, **_kwargs: SimpleNamespace(
            limit=lambda *_args, **_kwargs: SimpleNamespace(to_list=AsyncMock(return_value=[stamp]))
        )
    )
    passport_doc = SimpleNamespace(
        user_id="private-user",
        to_dict=lambda: {"id": "passport-id", "user_id": "private-user", "user_name": "Traveler"},
    )

    with patch.object(passport.DigitalPassport, "find_one", new=AsyncMock(return_value=passport_doc)) as find_passport:
        with patch.object(passport.PassportStamp, "find", return_value=query):
            result = await passport.get_shared_passport("unguessable-capability")

    find_passport.assert_awaited_once_with({"share_token": "unguessable-capability"})
    assert "user_id" not in result["passport"]
    assert "trip_id" not in result["stamps"][0]
    assert "latitude" not in result["stamps"][0]
    assert "image_url" not in result["stamps"][0]  # photos keep EXIF GPS


@pytest.mark.asyncio
async def test_stamp_image_is_served_only_to_its_owner():
    stamp_id = ObjectId()
    stamp = SimpleNamespace(user_id="owner", storage_key="stamps/owner/abc.jpg")
    served = AsyncMock(return_value="image-response")

    with patch.object(passport.PassportStamp, "get", new=AsyncMock(return_value=stamp)):
        with patch.object(passport.file_storage, "download_response", new=served):
            with pytest.raises(HTTPException) as denied:
                await passport.get_stamp_image(str(stamp_id), SimpleNamespace(id="someone-else"))
            result = await passport.get_stamp_image(str(stamp_id), SimpleNamespace(id="owner"))

    assert denied.value.status_code == 404
    assert result == "image-response"
    served.assert_awaited_once_with("stamps/owner/abc.jpg", "abc.jpg", "image/jpeg")


@pytest.mark.asyncio
async def test_map_builder_access_denies_non_member():
    trip_id = ObjectId()
    trip = SimpleNamespace(id=trip_id, owner_id="trip-owner")
    user = SimpleNamespace(id="unrelated-user")

    with patch.object(map_builder.Trip, "get", new=AsyncMock(return_value=trip)):
        with patch.object(map_builder.Participant, "find_one", new=AsyncMock(return_value=None)):
            with pytest.raises(HTTPException) as denied:
                await map_builder.verify_trip_access(str(trip_id), user)

    assert denied.value.status_code == 403


@pytest.mark.asyncio
async def test_invitation_cannot_be_bound_to_the_wrong_signed_in_account():
    invite = SimpleNamespace(
        status=invitation.InvitationStatus.PENDING,
        is_expired=lambda: False,
        email="invited@example.test",
    )
    user = SimpleNamespace(id="wrong-user", email="attacker@example.test")

    with patch.object(invitation.Invitation, "find_one", new=AsyncMock(return_value=invite)):
        with pytest.raises(HTTPException) as denied:
            await invitation.accept_invitation("invite-capability", current_user=user)

    assert denied.value.status_code == 403


@pytest.mark.asyncio
async def test_invitation_acceptance_links_existing_participant_to_matching_account():
    invite = SimpleNamespace(
        status=invitation.InvitationStatus.PENDING,
        is_expired=lambda: False,
        email="invited@example.test",
        trip_id=str(ObjectId()),
        accepted_at=None,
        participant_id=None,
        save=AsyncMock(),
    )
    participant = SimpleNamespace(
        id=ObjectId(),
        user_id=None,
        status=invitation.ParticipantStatus.INVITED,
        joined_at=None,
        save=AsyncMock(),
    )
    user = SimpleNamespace(id=ObjectId(), email="invited@example.test")

    with patch.object(invitation.Invitation, "find_one", new=AsyncMock(return_value=invite)):
        with patch.object(invitation.Participant, "find_one", new=AsyncMock(return_value=participant)):
            result = await invitation.accept_invitation("invite-capability", current_user=user)

    assert participant.user_id == str(user.id)
    assert participant.status == invitation.ParticipantStatus.ACCEPTED
    participant.save.assert_awaited_once()
    invite.save.assert_awaited_once()
    assert result["participant_id"] == str(participant.id)


@pytest.mark.asyncio
async def test_trip_duplicate_access_denies_unrelated_user():
    trip_id = ObjectId()
    trip_doc = SimpleNamespace(id=trip_id, owner_id="trip-owner")
    user = SimpleNamespace(id="unrelated-user", email="other@example.test")

    with patch.object(trip_router.Trip, "get", new=AsyncMock(return_value=trip_doc)):
        with patch.object(trip_router.Participant, "find_one", new=AsyncMock(return_value=None)):
            with pytest.raises(HTTPException) as denied:
                await trip_router._get_trip_with_access(str(trip_id), user)

    assert denied.value.status_code == 403


def test_number_answers_outside_limits_are_rejected():
    q = SimpleNamespace(questions=[
        {"question_text": "Max walk (km)?", "question_type": "number", "min_value": 1, "max_value": 30},
    ])
    questionnaire._check_answers(q, {"0": "12"})
    questionnaire._check_answers(q, {"0": ""})
    with pytest.raises(HTTPException) as too_far:
        questionnaire._check_answers(q, {"0": "99"})
    assert too_far.value.status_code == 422
    assert "between 1 and 30" in too_far.value.detail


def test_expense_dates_must_be_near_the_trip():
    from datetime import datetime
    from backend.routers import expense
    trip = SimpleNamespace(start_date=datetime(2027, 3, 5), end_date=datetime(2027, 3, 8))
    expense._ensure_date_fits_trip(trip, datetime(2026, 11, 1))  # booked months ahead
    expense._ensure_date_fits_trip(trip, datetime(2027, 3, 20))  # paid after returning
    with pytest.raises(HTTPException) as too_early:
        expense._ensure_date_fits_trip(trip, datetime(2020, 1, 1))
    assert too_early.value.status_code == 422


def test_daily_average_counts_trip_days_not_expense_dates():
    from datetime import date, datetime
    from backend.routers import expense
    trip = SimpleNamespace(start_date=datetime(2027, 5, 14), end_date=datetime(2027, 5, 17))
    assert expense._trip_days_so_far(trip, today=date(2027, 1, 1)) == 4   # before departure
    assert expense._trip_days_so_far(trip, today=date(2027, 5, 15)) == 2  # second day of the trip
    assert expense._trip_days_so_far(trip, today=date(2027, 6, 1)) == 4   # after return


@pytest.mark.asyncio
async def test_default_questionnaire_is_owner_only_and_idempotent():
    trip_id = ObjectId()
    trip = SimpleNamespace(id=trip_id, owner_id="owner-id")

    with patch.object(questionnaire.Trip, "get", new=AsyncMock(return_value=trip)):
        with pytest.raises(HTTPException) as denied:
            await questionnaire.add_default_questionnaire(str(trip_id), SimpleNamespace(id="someone-else"))
        assert denied.value.status_code == 403

        existing = SimpleNamespace(to_dict=lambda: {"id": "existing"})
        with patch.object(questionnaire.Questionnaire, "find_one", new=AsyncMock(return_value=existing)):
            result = await questionnaire.add_default_questionnaire(str(trip_id), SimpleNamespace(id="owner-id"))
        assert result == {"id": "existing"}
