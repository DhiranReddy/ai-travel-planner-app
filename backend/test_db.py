from pymongo import MongoClient
import certifi
import os
from dotenv import load_dotenv

load_dotenv()
url = os.getenv("MONGODB_URL")

try:
    client = MongoClient(url, serverSelectionTimeoutMS=5000, tlsCAFile=certifi.where())
    client.admin.command('ping')
    print("MongoDB connection successful")
except Exception as e:
    print("MongoDB connection failed:", str(e))

