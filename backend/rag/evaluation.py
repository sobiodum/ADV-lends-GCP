"""Evaluation utilities for RAG retrieval quality metrics."""
from typing import List


def calculate_retrieval_metrics(retrieved_sources: List[str], expected_sources: List[str]) -> dict:
    """Calculate precision, recall, F1 for retrieval."""
    retrieved_set = set(retrieved_sources)
    expected_set = set(expected_sources)

    true_positives = len(retrieved_set & expected_set)
    precision = true_positives / len(retrieved_set) if retrieved_set else 0.0
    recall = true_positives / len(expected_set) if expected_set else 0.0
    f1 = 2 * (precision * recall) / (precision + recall) if (precision + recall) > 0 else 0.0

    return {
        "precision": round(precision, 3),
        "recall": round(recall, 3),
        "f1_score": round(f1, 3),
        "retrieved_sources": list(retrieved_set),
        "expected_sources": list(expected_set),
        "missing_sources": list(expected_set - retrieved_set),
        "extra_sources": list(retrieved_set - expected_set)
    }
