"""
Test script to verify FastAPI backend setup
"""
import sys

print("Python version:", sys.version)
print("\nTesting imports...")

try:
    import fastapi
    print("✓ FastAPI installed")
except ImportError as e:
    print("✗ FastAPI not installed:", e)

try:
    import uvicorn
    print("✓ Uvicorn installed")
except ImportError as e:
    print("✗ Uvicorn not installed:", e)

try:
    import sqlalchemy
    print("✓ SQLAlchemy installed")
except ImportError as e:
    print("✗ SQLAlchemy not installed:", e)

try:
    import psycopg2
    print("✓ psycopg2-binary installed")
except ImportError as e:
    print("✗ psycopg2-binary not installed:", e)

try:
    import pydantic
    print("✓ Pydantic installed")
except ImportError as e:
    print("✗ Pydantic not installed:", e)

try:
    from dotenv import load_dotenv
    print("✓ python-dotenv installed")
except ImportError as e:
    print("✗ python-dotenv not installed:", e)

print("\n" + "="*50)
print("Setup verification complete!")
print("="*50)
