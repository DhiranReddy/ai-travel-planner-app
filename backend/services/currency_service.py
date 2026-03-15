"""Currency conversion service with in-memory rate caching."""

from datetime import datetime, timedelta
from typing import Dict
import httpx


class CurrencyService:
    RATE_TTL = timedelta(hours=6)

    def __init__(self) -> None:
        self._cache: Dict[str, dict] = {}

    async def get_rates(self, base: str = "USD") -> dict:
        base = base.upper()
        now = datetime.utcnow()

        cached = self._cache.get(base)
        if cached and now - cached["fetched_at"] < self.RATE_TTL:
            return {
                "base": base,
                "date": cached["date"],
                "rates": cached["rates"],
                "source": "open.er-api.com",
                "cached": True,
            }

        url = f"https://open.er-api.com/v6/latest/{base}"
        async with httpx.AsyncClient(timeout=10.0) as client:
            response = await client.get(url)
            response.raise_for_status()
            payload = response.json()

        if payload.get("result") != "success" or "rates" not in payload:
            raise ValueError("Failed to fetch currency exchange rates")

        rates = payload["rates"]
        self._cache[base] = {
            "rates": rates,
            "date": payload.get("time_last_update_utc", now.isoformat()),
            "fetched_at": now,
        }

        return {
            "base": base,
            "date": self._cache[base]["date"],
            "rates": rates,
            "source": "open.er-api.com",
            "cached": False,
        }

    async def convert(self, amount: float, from_currency: str, to_currency: str) -> dict:
        from_currency = from_currency.upper()
        to_currency = to_currency.upper()

        if from_currency == to_currency:
            return {
                "amount": amount,
                "from_currency": from_currency,
                "to_currency": to_currency,
                "converted_amount": round(amount, 2),
                "rate": 1.0,
            }

        rates_payload = await self.get_rates(from_currency)
        rates = rates_payload["rates"]
        if to_currency not in rates:
            raise ValueError(f"Unsupported target currency: {to_currency}")

        rate = float(rates[to_currency])
        converted = amount * rate
        return {
            "amount": amount,
            "from_currency": from_currency,
            "to_currency": to_currency,
            "converted_amount": round(converted, 2),
            "rate": rate,
        }

    async def get_supported_currencies(self, base: str = "USD") -> list[str]:
        rates_payload = await self.get_rates(base)
        codes = sorted(rates_payload["rates"].keys())
        if base.upper() not in codes:
            codes.append(base.upper())
            codes.sort()
        return codes


currency_service = CurrencyService()
