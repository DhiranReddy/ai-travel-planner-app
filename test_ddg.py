import httpx
import re
import urllib.parse
import json

def get_ddg_image(query: str):
    headers = {
        "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Safari/537.36"
    }
    
    # Step 1: Get vqd token
    print(f"Searching token for: {query}")
    url = f"https://duckduckgo.com/?q={urllib.parse.quote(query)}&iax=images&ia=images"
    r = httpx.get(url, headers=headers, follow_redirects=True)
    m = re.search(r"vqd=([0-9-]+)", r.text)
    if not m:
        # try another regex
        m = re.search(r'vqd=["\']([^"\']+)["\']', r.text)
        
    if not m:
        print("Could not find vqd token")
        return None
        
    vqd = m.group(1)
    print(f"Found vqd token: {vqd}")
    
    # Step 2: Query JSON API
    api_url = "https://duckduckgo.com/i.js"
    params = {
        "l": "us-en",
        "o": "json",
        "q": query,
        "vqd": vqd,
        "f": ",,,",
        "p": "1"
    }
    
    r2 = httpx.get(api_url, params=params, headers=headers)
    print(f"API Response Status: {r2.status_code}")
    data = r2.json()
    results = data.get("results", [])
    if results:
        print(f"Found {len(results)} images")
        for res in results[:3]:
            print(f"Title: {res.get('title')}\nURL: {res.get('image')}\n")
        return results[0].get("image")
    else:
        print("No results")
        return None

get_ddg_image("Eiffel Tower Paris")
