"""In-Memory Cache for Voice Processing Context."""

import asyncio
from datetime import datetime, timedelta
from typing import Optional, List, Callable, Awaitable


class ContextCache:
    """
    In-Memory Cache for Voice Processing Context.

    Caches locations and items to avoid repeated DB calls during
    quick successive voice commands. Uses TTL-based invalidation.
    """

    def __init__(self, ttl_seconds: int = 30):
        self._cache: dict[str, dict[str, object]] = {}
        self._ttl = timedelta(seconds=ttl_seconds)
        self._lock = asyncio.Lock()

    def is_valid(self, household_id: str) -> bool:
        """Check if cache is still valid based on TTL."""
        entry = self._cache.get(household_id)
        if not entry or not entry.get("last_fetch"):
            return False
        last_fetch: datetime = entry["last_fetch"]  # type: ignore[assignment]
        return datetime.now() - last_fetch < self._ttl

    async def get_context(
        self,
        household_id: str,
        fetch_locations: Callable[[], Awaitable[List[dict]]],
        fetch_items: Callable[[], Awaitable[List[dict]]],
    ) -> tuple[List[dict], List[dict]]:
        """
        Get cached context or fetch fresh data.

        Fetches locations and items in parallel if cache is invalid.

        Args:
            fetch_locations: Async function to fetch locations from DB
            fetch_items: Async function to fetch items from DB

        Returns:
            Tuple of (locations, items)
        """
        async with self._lock:
            if not self.is_valid(household_id):
                # Parallel fetch for performance
                locations, items = await asyncio.gather(
                    fetch_locations(),
                    fetch_items()
                )
                self._cache[household_id] = {
                    "locations": locations,
                    "items": items,
                    "last_fetch": datetime.now(),
                }
            entry = self._cache.get(household_id, {})
            return entry.get("locations", []) or [], entry.get("items", []) or []

    def invalidate(self, household_id: Optional[str] = None) -> None:
        """
        Invalidate cache.

        Call this after DB mutations (create, update, delete) to ensure
        fresh data is fetched on next request.
        """
        if household_id is None:
            self._cache.clear()
            return
        self._cache.pop(household_id, None)

    @property
    def is_cached(self, household_id: str) -> bool:
        """Check if data is currently cached."""
        return household_id in self._cache and self.is_valid(household_id)

    @property
    def cache_age_seconds(self, household_id: str) -> Optional[float]:
        """Get age of cache in seconds, or None if not cached."""
        entry = self._cache.get(household_id)
        if not entry or not entry.get("last_fetch"):
            return None
        last_fetch: datetime = entry["last_fetch"]  # type: ignore[assignment]
        return (datetime.now() - last_fetch).total_seconds()


# Singleton instance with 30-second TTL
context_cache = ContextCache(ttl_seconds=30)
