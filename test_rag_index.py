"""
Test script for RAG indexing endpoint.

To run this:
    "C:\\Users\\FlorianKockler\\anaconda3\\envs\\conda1\\python.exe" test_rag_index.py

This script assumes:
- The backend is running at http://127.0.0.1:8000
- The requests library is installed in your conda1 environment
"""

import requests
import json
import sys

# Configuration
BACKEND_BASE_URL = "http://127.0.0.1:8000"
INDEX_ENDPOINT = f"{BACKEND_BASE_URL}/api/rag/index"

# Request payload
payload = {
    "paths": [
        "C:/Users/FlorianKockler/Documents/GitHub/investment-insight-generator/src/research_context_test"
    ]
}

def test_rag_index():
    """Test the RAG indexing endpoint."""
    print("=" * 80)
    print("Testing RAG Index Endpoint")
    print("=" * 80)
    print(f"\nEndpoint: {INDEX_ENDPOINT}")
    print(f"Payload:\n{json.dumps(payload, indent=2)}\n")
    
    try:
        # Make the POST request
        print("Sending POST request...")
        response = requests.post(INDEX_ENDPOINT, json=payload, timeout=300)
        
        # Print status code
        print(f"\n✓ HTTP Status Code: {response.status_code}")
        
        # Check if request was successful
        if response.status_code != 200:
            print(f"\n✗ Error: Backend returned non-200 status code")
            print(f"Response text:\n{response.text}")
            sys.exit(1)
        
        # Parse and print response JSON
        response_data = response.json()
        print(f"\n✓ Response JSON:")
        print(json.dumps(response_data, indent=2))
        
        # Print summary
        print("\n" + "=" * 80)
        print("✓ Indexing test completed successfully!")
        print("=" * 80)
        
        # Print key metrics if available
        if "documents_loaded" in response_data:
            print(f"\nDocuments loaded: {response_data['documents_loaded']}")
        if "chunks_created" in response_data:
            print(f"Chunks created: {response_data['chunks_created']}")
        if "time_taken_seconds" in response_data:
            print(f"Time taken: {response_data['time_taken_seconds']:.2f}s")
        
    except requests.exceptions.ConnectionError:
        print("\n✗ Error: Could not connect to backend.")
        print("Make sure the backend is running with:")
        print("    uvicorn backend.main:app --reload")
        sys.exit(1)
    except requests.exceptions.Timeout:
        print("\n✗ Error: Request timed out after 300 seconds.")
        sys.exit(1)
    except requests.exceptions.RequestException as e:
        print(f"\n✗ Error making request: {e}")
        sys.exit(1)
    except json.JSONDecodeError:
        print(f"\n✗ Error: Could not parse JSON response")
        print(f"Response text:\n{response.text}")
        sys.exit(1)

if __name__ == "__main__":
    test_rag_index()
