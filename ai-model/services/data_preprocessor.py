from typing import List, Dict, Any
from collections import Counter
import re

class DataPreprocessor:
    """
    Service for preprocessing and normalizing questionnaire responses.
    """
    
    def process(self, responses: List[Dict[str, Any]]) -> Dict[str, Any]:
        """
        Process and aggregate questionnaire responses.
        
        Steps:
        1. Normalize tags and categories
        2. Deduplicate responses
        3. Score and prioritize preferences
        4. Extract common themes
        5. Calculate statistics
        """
        
        if not responses:
            return {
                "aggregated": [],
                "statistics": {},
                "commonPreferences": [],
                "budgetRange": {},
                "accessibility": []
            }
        
        # Aggregate all answers
        all_answers = []
        for response in responses:
            if isinstance(response, dict) and 'answers' in response:
                all_answers.extend(response['answers'])
        
        # Extract and normalize preferences
        preferences = self._extract_preferences(all_answers)
        
        # Calculate budget statistics
        budget_stats = self._calculate_budget_stats(all_answers)
        
        # Extract accessibility requirements
        accessibility = self._extract_accessibility(all_answers)
        
        # Find common interests
        common_interests = self._find_common_interests(all_answers)
        
        # Extract dietary restrictions
        dietary = self._extract_dietary_restrictions(all_answers)
        
        return {
            "aggregated": all_answers,
            "statistics": {
                "totalResponses": len(responses),
                "totalAnswers": len(all_answers),
                "budgetStats": budget_stats,
                "commonInterests": common_interests,
                "dietaryRestrictions": dietary
            },
            "commonPreferences": preferences,
            "budgetRange": budget_stats,
            "accessibility": accessibility,
            "priorities": self._calculate_priorities(all_answers)
        }
    
    def _extract_preferences(self, answers: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        """Extract and normalize user preferences."""
        preferences = []
        
        for answer in answers:
            question_id = answer.get('questionId', '')
            value = answer.get('value')
            
            # Normalize text values
            if isinstance(value, str):
                value = self._normalize_text(value)
            
            preferences.append({
                "questionId": question_id,
                "value": value,
                "normalized": value
            })
        
        return preferences
    
    def _calculate_budget_stats(self, answers: List[Dict[str, Any]]) -> Dict[str, Any]:
        """Calculate budget-related statistics."""
        budgets = []
        
        for answer in answers:
            question_id = answer.get('questionId', '').lower()
            if 'budget' in question_id or 'cost' in question_id:
                value = answer.get('value')
                if isinstance(value, (int, float)):
                    budgets.append(float(value))
        
        if not budgets:
            return {
                "min": 0,
                "max": 0,
                "average": 0,
                "total": 0
            }
        
        return {
            "min": min(budgets),
            "max": max(budgets),
            "average": sum(budgets) / len(budgets),
            "total": sum(budgets)
        }
    
    def _extract_accessibility(self, answers: List[Dict[str, Any]]) -> List[str]:
        """Extract accessibility requirements."""
        accessibility = []
        
        for answer in answers:
            question_id = answer.get('questionId', '').lower()
            if 'accessibility' in question_id or 'mobility' in question_id:
                value = answer.get('value')
                if isinstance(value, list):
                    accessibility.extend(value)
                elif isinstance(value, str):
                    accessibility.append(value)
        
        # Deduplicate
        return list(set(accessibility))
    
    def _find_common_interests(self, answers: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        """Find common interests across participants."""
        interests = []
        
        for answer in answers:
            question_id = answer.get('questionId', '').lower()
            if 'interest' in question_id or 'activity' in question_id or 'preference' in question_id:
                value = answer.get('value')
                if isinstance(value, list):
                    interests.extend(value)
                elif isinstance(value, str):
                    interests.append(value)
        
        # Count occurrences
        interest_counts = Counter(interests)
        
        # Return sorted by frequency
        return [
            {"interest": interest, "count": count}
            for interest, count in interest_counts.most_common(10)
        ]
    
    def _extract_dietary_restrictions(self, answers: List[Dict[str, Any]]) -> List[str]:
        """Extract dietary restrictions."""
        dietary = []
        
        for answer in answers:
            question_id = answer.get('questionId', '').lower()
            if 'diet' in question_id or 'food' in question_id or 'restriction' in question_id:
                value = answer.get('value')
                if isinstance(value, list):
                    dietary.extend(value)
                elif isinstance(value, str):
                    dietary.append(value)
        
        # Deduplicate
        return list(set(dietary))
    
    def _calculate_priorities(self, answers: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        """Calculate priorities based on ratings and rankings."""
        priorities = []
        
        for answer in answers:
            question_id = answer.get('questionId', '')
            value = answer.get('value')
            
            # Check if it's a rating or priority question
            if isinstance(value, (int, float)) and 0 <= value <= 10:
                priorities.append({
                    "item": question_id,
                    "score": float(value)
                })
        
        # Sort by score
        priorities.sort(key=lambda x: x['score'], reverse=True)
        
        return priorities[:10]  # Top 10 priorities
    
    def _normalize_text(self, text: str) -> str:
        """Normalize text by removing extra spaces, converting to lowercase, etc."""
        if not isinstance(text, str):
            return text
        
        # Convert to lowercase
        text = text.lower()
        
        # Remove extra whitespace
        text = re.sub(r'\s+', ' ', text).strip()
        
        return text
