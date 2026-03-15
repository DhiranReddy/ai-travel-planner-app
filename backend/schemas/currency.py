"""Currency schemas."""

from pydantic import BaseModel, Field
from typing import Dict, List


class ExchangeRatesResponse(BaseModel):
    base: str
    date: str
    rates: Dict[str, float]
    source: str
    cached: bool


class ConvertCurrencyRequest(BaseModel):
    amount: float = Field(..., gt=0)
    from_currency: str = Field(..., min_length=3, max_length=3)
    to_currency: str = Field(..., min_length=3, max_length=3)


class ConvertCurrencyResponse(BaseModel):
    amount: float
    from_currency: str
    to_currency: str
    converted_amount: float
    rate: float


class SupportedCurrenciesResponse(BaseModel):
    currencies: List[str]


class ConvertedExpenseSummaryResponse(BaseModel):
    trip_id: str
    from_currency: str
    to_currency: str
    rate: float
    total_expenses: float
    outstanding_amount: float
    by_category: Dict[str, float]
