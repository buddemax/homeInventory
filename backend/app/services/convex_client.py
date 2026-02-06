import os
import httpx
from typing import Any, Optional
from dotenv import load_dotenv

load_dotenv()


class ConvexClient:
    def __init__(self):
        self.url = os.getenv("CONVEX_URL")
        self.deploy_key = os.getenv("CONVEX_DEPLOY_KEY")

        if not self.url:
            raise ValueError("CONVEX_URL environment variable is required")

    @property
    def headers(self) -> dict:
        headers = {"Content-Type": "application/json"}
        if self.deploy_key:
            headers["Authorization"] = f"Convex {self.deploy_key}"
        return headers

    async def query(self, function_name: str, args: Optional[dict] = None) -> Any:
        async with httpx.AsyncClient() as client:
            response = await client.post(
                f"{self.url}/api/query",
                headers=self.headers,
                json={
                    "path": function_name,
                    "args": args or {},
                },
            )
            response.raise_for_status()
            result = response.json()
            return result.get("value")

    async def mutation(self, function_name: str, args: Optional[dict] = None) -> Any:
        async with httpx.AsyncClient() as client:
            response = await client.post(
                f"{self.url}/api/mutation",
                headers=self.headers,
                json={
                    "path": function_name,
                    "args": args or {},
                },
            )
            result = response.json()
            if "errorMessage" in result:
                raise Exception(result["errorMessage"])
            response.raise_for_status()
            return result.get("value")

    async def action(self, function_name: str, args: Optional[dict] = None) -> Any:
        async with httpx.AsyncClient() as client:
            response = await client.post(
                f"{self.url}/api/action",
                headers=self.headers,
                json={
                    "path": function_name,
                    "args": args or {},
                },
            )
            response.raise_for_status()
            result = response.json()
            return result.get("value")


convex = ConvexClient()
