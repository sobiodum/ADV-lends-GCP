"""
Task 6: Chunk Size Comparison Utility

This module provides utilities to test different chunk sizes and measure their
impact on retrieval quality using precision/recall/F1 metrics.

Usage:
    python -m backend.test_chunk_sizes
"""
from typing import Dict, List
from .rag.orchestrator import RAGOrchestrator
from .rag.evaluation import calculate_retrieval_metrics
from .rag.config import DEFAULT_TOP_K


# Test queries with expected relevant documents
TEST_QUERIES = [
    {
        "query": "What are the latest labor market trends?",
        "expected_sources": [
            "Dollar Faces Further Strain as Signals of Labor Softness Build.msg"
        ],
        "tags": None
    },
    # Add more test queries as needed
]


def test_chunk_size(
    chunk_size: int,
    chunk_overlap: int,
    test_queries: List[Dict] = TEST_QUERIES,
    top_k: int = DEFAULT_TOP_K
) -> Dict:
    """
    Test a specific chunk size configuration and return evaluation metrics.
    
    Args:
        chunk_size: Size of text chunks in characters
        chunk_overlap: Overlap between consecutive chunks
        test_queries: List of test queries with expected sources
        top_k: Number of chunks to retrieve per query
        
    Returns:
        Dict with:
            - chunk_size: The tested chunk size
            - chunk_overlap: The tested chunk overlap
            - avg_precision: Average precision across all queries
            - avg_recall: Average recall across all queries
            - avg_f1: Average F1 score across all queries
            - query_results: Detailed results for each query
    """
    # Note: This requires re-indexing with new chunk parameters
    # For now, this is a template - actual implementation would need
    # to temporarily modify config and re-index
    
    print(f"\n=== Testing chunk_size={chunk_size}, chunk_overlap={chunk_overlap} ===")
    
    # Initialize orchestrator (would need to pass chunk params)
    orchestrator = RAGOrchestrator()
    
    query_results = []
    total_precision = 0.0
    total_recall = 0.0
    total_f1 = 0.0
    
    for test_case in test_queries:
        query = test_case["query"]
        expected = test_case["expected_sources"]
        tags = test_case.get("tags")
        
        # Retrieve chunks
        result = orchestrator.query(
            query=query,
            top_k=top_k,
            tags=tags
        )
        
        # Extract retrieved sources
        retrieved_sources = list(set(rc.chunk.source_path for rc in result.retrieved_chunks))
        
        # Calculate metrics
        metrics = calculate_retrieval_metrics(retrieved_sources, expected)
        
        query_results.append({
            "query": query,
            "expected": expected,
            "retrieved": retrieved_sources,
            "metrics": metrics
        })
        
        total_precision += metrics["precision"]
        total_recall += metrics["recall"]
        total_f1 += metrics["f1_score"]
        
        print(f"\nQuery: {query}")
        print(f"  Precision: {metrics['precision']:.3f}")
        print(f"  Recall: {metrics['recall']:.3f}")
        print(f"  F1: {metrics['f1_score']:.3f}")
    
    n_queries = len(test_queries)
    avg_precision = total_precision / n_queries if n_queries > 0 else 0.0
    avg_recall = total_recall / n_queries if n_queries > 0 else 0.0
    avg_f1 = total_f1 / n_queries if n_queries > 0 else 0.0
    
    print(f"\n--- Averages ---")
    print(f"Avg Precision: {avg_precision:.3f}")
    print(f"Avg Recall: {avg_recall:.3f}")
    print(f"Avg F1: {avg_f1:.3f}")
    
    return {
        "chunk_size": chunk_size,
        "chunk_overlap": chunk_overlap,
        "avg_precision": avg_precision,
        "avg_recall": avg_recall,
        "avg_f1": avg_f1,
        "query_results": query_results
    }


def compare_chunk_sizes(
    chunk_configs: List[Dict[str, int]],
    test_queries: List[Dict] = TEST_QUERIES
) -> List[Dict]:
    """
    Compare multiple chunk size configurations.
    
    Args:
        chunk_configs: List of dicts with 'chunk_size' and 'chunk_overlap' keys
        test_queries: List of test queries with expected sources
        
    Returns:
        List of results from test_chunk_size() for each configuration
    """
    results = []
    
    for config in chunk_configs:
        result = test_chunk_size(
            chunk_size=config["chunk_size"],
            chunk_overlap=config["chunk_overlap"],
            test_queries=test_queries
        )
        results.append(result)
    
    # Print comparison table
    print("\n\n=== Chunk Size Comparison ===")
    print(f"{'Chunk Size':<12} {'Overlap':<10} {'Avg Precision':<15} {'Avg Recall':<15} {'Avg F1':<10}")
    print("-" * 72)
    for r in results:
        print(f"{r['chunk_size']:<12} {r['chunk_overlap']:<10} "
              f"{r['avg_precision']:<15.3f} {r['avg_recall']:<15.3f} {r['avg_f1']:<10.3f}")
    
    return results


if __name__ == "__main__":
    # Example: Compare different chunk sizes
    configs = [
        {"chunk_size": 400, "chunk_overlap": 50},
        {"chunk_size": 800, "chunk_overlap": 100},  # current default
        {"chunk_size": 1200, "chunk_overlap": 150},
    ]
    
    compare_chunk_sizes(configs)
