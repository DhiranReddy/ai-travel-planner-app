"""The preferences questionnaire every new trip starts with.

Created by the API together with the trip, so opening the trip page never writes data.
It asks only what the trip does not already know: group size, dates, budget and
currency come from the trip and its participants.
"""

from backend.models.questionnaire import Questionnaire

DEFAULT_TITLE = "Trip preferences"
DEFAULT_DESCRIPTION = "Answer a few questions so the plan fits the group."

DEFAULT_QUESTIONS: list[dict] = [
    {
        "question_text": "What type of accommodation do you prefer?",
        "question_type": "multiple_choice",
        "options": ["Budget hostel", "Mid-range hotel", "Luxury hotel", "Apartment or holiday rental", "Boutique hotel"],
        "required": True,
    },
    {
        "question_text": "What pace suits you?",
        "question_type": "multiple_choice",
        "options": ["Relaxed, with lots of downtime", "Balanced", "Fast, see as much as possible"],
        "required": True,
    },
    {
        "question_text": "What do you most want to do?",
        "question_type": "multi_select",
        "options": [
            "Culture and museums", "Outdoors and adventure", "Food and drink", "Shopping and markets",
            "Nightlife", "Beaches and relaxing", "Sightseeing and photography",
        ],
        "help_text": "Pick as many as you like.",
        "required": False,
    },
    {
        "question_text": "How active do you want each day to be?",
        "question_type": "multiple_choice",
        "options": ["Easy walks and rides", "Some walking and short hikes", "Long hikes and active days"],
        "required": False,
    },
    {
        "question_text": "How do you like to get around?",
        "question_type": "multi_select",
        "options": ["Public transport", "Taxi or ride-share", "Rental car", "Walking or cycling", "Guided tours"],
        "help_text": "Pick as many as you like.",
        "required": False,
    },
    {
        "question_text": "Any dietary needs or food preferences?",
        "question_type": "text",
        "required": False,
    },
    {
        "question_text": "Any places, events or experiences you want included?",
        "question_type": "text",
        "help_text": "A birthday dinner, a match, a museum you have always wanted to see.",
        "required": False,
    },
    {
        "question_text": "Anything the plan should avoid?",
        "question_type": "text",
        "help_text": "For example crowded spots, clubs or spicy food.",
        "required": False,
    },
]


def build_default_questionnaire(trip_id: str, created_by: str) -> Questionnaire:
    return Questionnaire(
        trip_id=trip_id,
        title=DEFAULT_TITLE,
        description=DEFAULT_DESCRIPTION,
        questions=[dict(q) for q in DEFAULT_QUESTIONS],
        is_active=True,
        created_by=created_by,
    )
