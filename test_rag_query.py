"""
Test script for RAG Query API endpoint

Usage:
    python test_rag_query.py

Prerequisites:
    - Backend server running on http://localhost:5174
    - Documents indexed via /api/rag/index endpoint
    - Ollama running with llama3.1:8b model available
"""

import requests
import json
from typing import Optional


def test_rag_query(
    query: str,
    model: str = "llama3.1:8b",
    tags: Optional[str] = None,
    top_k: int = 10,
    base_url: str = "http://localhost:5174"
):
    """
    Test the RAG query endpoint.
    
    Args:
        query: User question
        model: Ollama model to use
        tags: Optional tags to enhance query
        top_k: Number of chunks to retrieve (1-50)
        base_url: Backend server URL
    """
    endpoint = f"{base_url}/api/rag/query"
    
    # Prepare request payload
    payload = {
        "query": query,
        "model": model,
        "top_k": top_k
    }
    
    if tags:
        payload["tags"] = tags
    
    print("=" * 80)
    print(f"Testing RAG Query Endpoint: {endpoint}")
    print("=" * 80)
    print(f"\nRequest payload:")
    print(json.dumps(payload, indent=2))
    print("\n" + "-" * 80)
    
    try:
        # Send POST request
        response = requests.post(
            endpoint,
            json=payload,
            headers={"Content-Type": "application/json"},
            timeout=120  # 2 minute timeout for LLM generation
        )
        
        # Check response status
        print(f"\nStatus Code: {response.status_code}")
        
        if response.status_code == 200:
            data = response.json()
            
            print("\n" + "=" * 80)
            print("ANSWER:")
            print("=" * 80)
            print(data.get("answer", "No answer"))
            
            print("\n" + "=" * 80)
            print(f"SOURCES ({len(data.get('sources', []))}):")
            print("=" * 80)
            for i, source in enumerate(data.get("sources", []), 1):
                print(f"\n{i}. {source.get('filename')} ({source.get('date')})")
                print(f"   Citation: {source.get('citation')}")
                print(f"   Snippet: {source.get('snippet')[:150]}...")
            
            print("\n" + "=" * 80)
            print("TIMING:")
            print("=" * 80)
            print(f"Retrieval time: {data.get('retrieval_time_ms')} ms")
            print(f"Generation time: {data.get('generation_time_ms')} ms")
            print(f"Total time: {data.get('retrieval_time_ms', 0) + data.get('generation_time_ms', 0)} ms")
            
            print("\n" + "=" * 80)
            print("SUCCESS")
            print("=" * 80)
            
        else:
            print("\n" + "=" * 80)
            print("ERROR:")
            print("=" * 80)
            try:
                error_data = response.json()
                print(json.dumps(error_data, indent=2))
            except:
                print(response.text)
                
    except requests.exceptions.ConnectionError:
        print("\n❌ ERROR: Could not connect to backend server.")
        print("   Make sure the backend is running on http://localhost:5174")
        
    except requests.exceptions.Timeout:
        print("\n❌ ERROR: Request timed out.")
        print("   LLM generation may be taking too long or server is not responding.")
        
    except Exception as e:
        print(f"\n❌ ERROR: {type(e).__name__}: {e}")


def test_rag_status(base_url: str = "http://localhost:5174"):
    """Test the RAG status endpoint."""
    endpoint = f"{base_url}/api/rag/status"
    
    print("\n" + "=" * 80)
    print(f"Testing RAG Status Endpoint: {endpoint}")
    print("=" * 80)
    
    try:
        response = requests.get(endpoint, timeout=10)
        
        if response.status_code == 200:
            data = response.json()
            print("\nRAG System Status:")
            print(f"  Indexed Documents: {data.get('indexed_documents')}")
            print(f"  Indexed Chunks: {data.get('indexed_chunks')}")
            print(f"  Embedding Model: {data.get('embedding_model')}")
            print(f"  Vector Store Size: {data.get('vector_store_size_mb')} MB")
        else:
            print(f"Error: {response.status_code}")
            print(response.text)
            
    except Exception as e:
        print(f"Error: {e}")


if __name__ == "__main__":
    # First check status
    test_rag_status()
    
    print("\n" * 2)
    
    # Test query
    test_rag_query(
        query="What are the key risks to the dollar outlook?",
        model="llama3.1:8b",
        tags="Markets, Currency",
        top_k=5
    )
