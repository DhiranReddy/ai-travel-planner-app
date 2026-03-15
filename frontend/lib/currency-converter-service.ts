import apiClient from './api-client';

export interface ExchangeRatesResponse {
  base: string;
  date: string;
  rates: Record<string, number>;
  source: string;
  cached: boolean;
}

export interface ConvertCurrencyResponse {
  amount: number;
  from_currency: string;
  to_currency: string;
  converted_amount: number;
  rate: number;
}

export interface ConvertedExpenseSummaryResponse {
  trip_id: string;
  from_currency: string;
  to_currency: string;
  rate: number;
  total_expenses: number;
  outstanding_amount: number;
  by_category: Record<string, number>;
}

class CurrencyConverterService {
  async getRates(base: string): Promise<ExchangeRatesResponse> {
    const response = await apiClient.get('/currency/rates', { params: { base } });
    return response.data;
  }

  async convert(amount: number, fromCurrency: string, toCurrency: string): Promise<ConvertCurrencyResponse> {
    const response = await apiClient.post('/currency/convert', {
      amount,
      from_currency: fromCurrency,
      to_currency: toCurrency,
    });
    return response.data;
  }

  async getConvertedTripSummary(tripId: string, targetCurrency: string): Promise<ConvertedExpenseSummaryResponse> {
    const response = await apiClient.get(`/currency/trip/${tripId}/summary`, {
      params: { target_currency: targetCurrency },
    });
    return response.data;
  }
}

export const currencyConverterService = new CurrencyConverterService();
