"""
Script to fix invalid password hashes in the database
"""
import asyncio
from motor.motor_asyncio import AsyncIOMotorClient
from beanie import init_beanie
from backend.models.user import User
from backend.services.auth_service import get_password_hash
from backend.utils.config import config

async def fix_passwords():
    """Check and fix invalid password hashes"""
    
    # Connect to MongoDB
    client = AsyncIOMotorClient(config.MONGODB_URL)
    await init_beanie(database=client[config.MONGODB_DB_NAME], document_models=[User])
    
    print("Connected to MongoDB")
    
    # Find all users
    users = await User.find_all().to_list()
    print(f"Found {len(users)} users")
    
    for user in users:
        print(f"\nChecking user: {user.email}")
        print(f"Current hash: {user.hashed_password[:50]}...")
        
        # Check if hash looks valid (pbkdf2_sha256 hashes start with $pbkdf2-sha256$)
        if not user.hashed_password.startswith("$pbkdf2-sha256$"):
            print(f"  ⚠ Invalid hash format detected!")
            
            # If the password looks like plain text, we can rehash it
            # WARNING: This assumes the stored value is the plain password
            # In production, you'd want to force a password reset instead
            
            print(f"  → Assuming stored value is plain password, rehashing...")
            new_hash = get_password_hash(user.hashed_password)
            user.hashed_password = new_hash
            await user.save()
            print(f"  ✓ Password rehashed successfully")
            print(f"  New hash: {user.hashed_password[:50]}...")
        else:
            print(f"  ✓ Hash format is valid")
    
    print("\n✓ All users checked and fixed")

if __name__ == "__main__":
    asyncio.run(fix_passwords())
