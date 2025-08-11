"""
FPL API Client Service

Handles communication with the official Fantasy Premier League API.
Provides rate limiting, error handling, and data validation.
"""

import logging
import asyncio
import aiohttp
import json
from typing import Dict, List, Optional, Any
from datetime import datetime, timedelta
import time
from dataclasses import dataclass
from enum import Enum

logger = logging.getLogger(__name__)

class APIEndpoint(Enum):
    """FPL API endpoints"""
    BOOTSTRAP_STATIC = "https://fantasy.premierleague.com/api/bootstrap-static/"
    FIXTURES = "https://fantasy.premierleague.com/api/fixtures/"
    GAMEWEEK_LIVE = "https://fantasy.premierleague.com/api/event/{}/live/"
    PLAYER_SUMMARY = "https://fantasy.premierleague.com/api/element-summary/{}/"
    TEAM_DATA = "https://fantasy.premierleague.com/api/entry/{}/event/{}/picks/"
    LEAGUE_STANDINGS = "https://fantasy.premierleague.com/api/leagues-classic/{}/standings/"
    MANAGER_HISTORY = "https://fantasy.premierleague.com/api/entry/{}/history/"

@dataclass
class RateLimitInfo:
    """Rate limiting information"""
    requests_per_minute: int = 60
    requests_per_hour: int = 1000
    current_minute_requests: int = 0
    current_hour_requests: int = 0
    minute_reset_time: datetime = None
    hour_reset_time: datetime = None

class FPLClient:
    """Official FPL API client with rate limiting and error handling"""

    def __init__(self):
        self.session: Optional[aiohttp.ClientSession] = None
        self.rate_limit = RateLimitInfo()
        self.request_queue = asyncio.Queue()
        self.is_processing_queue = False
        
        # Request tracking
        self.request_history = []
        self.failed_requests = []
        
        # Headers to mimic browser requests
        self.headers = {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36',
            'Accept': 'application/json',
            'Accept-Language': 'en-US,en;q=0.9',
            'Accept-Encoding': 'gzip, deflate, br',
            'Connection': 'keep-alive',
            'Upgrade-Insecure-Requests': '1',
        }

    async def initialize(self):
        """Initialize the FPL client"""
        try:
            logger.info("Initializing FPL Client...")
            
            # Create aiohttp session
            timeout = aiohttp.ClientTimeout(total=30)
            connector = aiohttp.TCPConnector(limit=10, limit_per_host=5)
            
            self.session = aiohttp.ClientSession(
                timeout=timeout,
                connector=connector,
                headers=self.headers
            )
            
            # Initialize rate limiting
            now = datetime.utcnow()
            self.rate_limit.minute_reset_time = now + timedelta(minutes=1)
            self.rate_limit.hour_reset_time = now + timedelta(hours=1)
            
            # Start request processing
            asyncio.create_task(self._process_request_queue())
            
            logger.info("✅ FPL Client initialized successfully")
            
        except Exception as e:
            logger.error(f"Failed to initialize FPL Client: {e}")
            raise

    async def get_bootstrap_static(self) -> Dict[str, Any]:
        """Get FPL bootstrap static data"""
        try:
            logger.debug("Fetching bootstrap static data")
            
            url = APIEndpoint.BOOTSTRAP_STATIC.value
            data = await self._make_request(url)
            
            # Validate essential data structure
            if not self._validate_bootstrap_data(data):
                raise ValueError("Invalid bootstrap data structure")
            
            logger.debug("✅ Bootstrap static data fetched successfully")
            return data
            
        except Exception as e:
            logger.error(f"Error fetching bootstrap static data: {e}")
            raise

    async def get_fixtures(self, gameweek: Optional[int] = None) -> List[Dict[str, Any]]:
        """Get fixtures data, optionally filtered by gameweek"""
        try:
            logger.debug(f"Fetching fixtures{f' for gameweek {gameweek}' if gameweek else ''}")
            
            url = APIEndpoint.FIXTURES.value
            if gameweek:
                url += f"?event={gameweek}"
            
            data = await self._make_request(url)
            
            if not isinstance(data, list):
                raise ValueError("Invalid fixtures data format")
            
            logger.debug(f"✅ Fetched {len(data)} fixtures")
            return data
            
        except Exception as e:
            logger.error(f"Error fetching fixtures: {e}")
            raise

    async def get_gameweek_live(self, gameweek: int) -> Dict[str, Any]:
        """Get live gameweek data"""
        try:
            logger.debug(f"Fetching live data for gameweek {gameweek}")
            
            url = APIEndpoint.GAMEWEEK_LIVE.value.format(gameweek)
            data = await self._make_request(url)
            
            if 'elements' not in data:
                raise ValueError("Invalid gameweek live data structure")
            
            logger.debug(f"✅ Live data for gameweek {gameweek} fetched successfully")
            return data
            
        except Exception as e:
            logger.error(f"Error fetching gameweek {gameweek} live data: {e}")
            raise

    async def get_player_summary(self, player_id: int) -> Dict[str, Any]:
        """Get detailed player summary"""
        try:
            logger.debug(f"Fetching player summary for player {player_id}")
            
            url = APIEndpoint.PLAYER_SUMMARY.value.format(player_id)
            data = await self._make_request(url)
            
            required_keys = ['fixtures', 'history', 'history_past']
            if not all(key in data for key in required_keys):
                raise ValueError("Invalid player summary data structure")
            
            logger.debug(f"✅ Player {player_id} summary fetched successfully")
            return data
            
        except Exception as e:
            logger.error(f"Error fetching player {player_id} summary: {e}")
            raise

    async def get_player_data(self, player_id: int, include_history: bool = True) -> Dict[str, Any]:
        """Get comprehensive player data"""
        try:
            # Get basic player data from bootstrap
            bootstrap = await self.get_bootstrap_static()
            players = bootstrap.get('elements', [])
            
            player_data = None
            for player in players:
                if player.get('id') == player_id:
                    player_data = player.copy()
                    break
            
            if not player_data:
                raise ValueError(f"Player {player_id} not found")
            
            # Add detailed history if requested
            if include_history:
                try:
                    summary = await self.get_player_summary(player_id)
                    player_data['detailed_history'] = summary.get('history', [])
                    player_data['fixtures'] = summary.get('fixtures', [])
                    player_data['history_past'] = summary.get('history_past', [])
                except Exception as e:
                    logger.warning(f"Could not fetch detailed history for player {player_id}: {e}")
                    # Continue without detailed history
            
            return player_data
            
        except Exception as e:
            logger.error(f"Error getting player {player_id} data: {e}")
            raise

    async def get_team_data(self, team_id: int, gameweek: Optional[int] = None) -> Dict[str, Any]:
        """Get FPL team data for specific gameweek"""
        try:
            if not gameweek:
                # Get current gameweek
                bootstrap = await self.get_bootstrap_static()
                events = bootstrap.get('events', [])
                for event in events:
                    if event.get('is_current') or event.get('is_next'):
                        gameweek = event.get('id')
                        break
                
                if not gameweek:
                    raise ValueError("Could not determine current gameweek")
            
            logger.debug(f"Fetching team {team_id} data for gameweek {gameweek}")
            
            url = APIEndpoint.TEAM_DATA.value.format(team_id, gameweek)
            data = await self._make_request(url)
            
            if 'picks' not in data:
                raise ValueError("Invalid team data structure")
            
            logger.debug(f"✅ Team {team_id} data for gameweek {gameweek} fetched successfully")
            return data
            
        except Exception as e:
            logger.error(f"Error fetching team {team_id} data: {e}")
            raise

    async def get_league_standings(self, league_id: int, page: int = 1) -> Dict[str, Any]:
        """Get league standings"""
        try:
            logger.debug(f"Fetching league {league_id} standings (page {page})")
            
            url = APIEndpoint.LEAGUE_STANDINGS.value.format(league_id)
            if page > 1:
                url += f"?page_standings={page}"
            
            data = await self._make_request(url)
            
            if 'standings' not in data:
                raise ValueError("Invalid league standings data structure")
            
            logger.debug(f"✅ League {league_id} standings fetched successfully")
            return data
            
        except Exception as e:
            logger.error(f"Error fetching league {league_id} standings: {e}")
            raise

    async def get_manager_history(self, manager_id: int) -> Dict[str, Any]:
        """Get manager's historical performance"""
        try:
            logger.debug(f"Fetching manager {manager_id} history")
            
            url = APIEndpoint.MANAGER_HISTORY.value.format(manager_id)
            data = await self._make_request(url)
            
            required_keys = ['current', 'past', 'chips']
            if not all(key in data for key in required_keys):
                raise ValueError("Invalid manager history data structure")
            
            logger.debug(f"✅ Manager {manager_id} history fetched successfully")
            return data
            
        except Exception as e:
            logger.error(f"Error fetching manager {manager_id} history: {e}")
            raise

    async def get_current_gameweek(self) -> Optional[Dict[str, Any]]:
        """Get current gameweek information"""
        try:
            bootstrap = await self.get_bootstrap_static()
            events = bootstrap.get('events', [])
            
            # Look for current gameweek
            for event in events:
                if event.get('is_current', False):
                    return event
            
            # If no current, look for next
            for event in events:
                if event.get('is_next', False):
                    return event
            
            return None
            
        except Exception as e:
            logger.error(f"Error getting current gameweek: {e}")
            return None

    async def health_check(self) -> Dict[str, Any]:
        """Perform health check on FPL API"""
        try:
            start_time = time.time()
            
            # Try to fetch bootstrap data
            bootstrap = await self.get_bootstrap_static()
            
            response_time = (time.time() - start_time) * 1000  # ms
            
            return {
                'status': 'healthy',
                'response_time_ms': round(response_time, 2),
                'timestamp': datetime.utcnow().isoformat(),
                'endpoints_available': True,
                'data_integrity': self._validate_bootstrap_data(bootstrap)
            }
            
        except Exception as e:
            return {
                'status': 'unhealthy',
                'error': str(e),
                'timestamp': datetime.utcnow().isoformat(),
                'endpoints_available': False
            }

    async def _make_request(self, url: str, max_retries: int = 3) -> Any:
        """Make HTTP request with rate limiting and retries"""
        if not self.session:
            raise RuntimeError("FPL Client not initialized")
        
        # Check rate limits
        await self._check_rate_limits()
        
        for attempt in range(max_retries):
            try:
                # Update rate limit counters
                self._update_rate_limit_counters()
                
                logger.debug(f"Making request to {url} (attempt {attempt + 1})")
                
                async with self.session.get(url) as response:
                    # Track request
                    self.request_history.append({
                        'url': url,
                        'status': response.status,
                        'timestamp': datetime.utcnow(),
                        'response_time': time.time()
                    })
                    
                    if response.status == 200:
                        data = await response.json()
                        logger.debug(f"✅ Request successful: {url}")
                        return data
                    
                    elif response.status == 429:  # Rate limited
                        retry_after = int(response.headers.get('Retry-After', 60))
                        logger.warning(f"Rate limited. Waiting {retry_after} seconds...")
                        await asyncio.sleep(retry_after)
                        continue
                    
                    elif response.status in [500, 502, 503, 504]:  # Server errors
                        if attempt < max_retries - 1:
                            wait_time = 2 ** attempt  # Exponential backoff
                            logger.warning(f"Server error {response.status}. Retrying in {wait_time} seconds...")
                            await asyncio.sleep(wait_time)
                            continue
                    
                    # Other errors
                    error_text = await response.text()
                    raise aiohttp.ClientResponseError(
                        request_info=response.request_info,
                        history=response.history,
                        status=response.status,
                        message=error_text
                    )
                    
            except asyncio.TimeoutError:
                logger.warning(f"Request timeout for {url} (attempt {attempt + 1})")
                if attempt < max_retries - 1:
                    await asyncio.sleep(2 ** attempt)
                    continue
                raise
                
            except aiohttp.ClientError as e:
                logger.error(f"Client error for {url}: {e}")
                if attempt < max_retries - 1:
                    await asyncio.sleep(2 ** attempt)
                    continue
                raise
        
        raise Exception(f"Failed to fetch {url} after {max_retries} attempts")

    async def _check_rate_limits(self):
        """Check and enforce rate limits"""
        now = datetime.utcnow()
        
        # Reset counters if time windows have passed
        if now >= self.rate_limit.minute_reset_time:
            self.rate_limit.current_minute_requests = 0
            self.rate_limit.minute_reset_time = now + timedelta(minutes=1)
        
        if now >= self.rate_limit.hour_reset_time:
            self.rate_limit.current_hour_requests = 0
            self.rate_limit.hour_reset_time = now + timedelta(hours=1)
        
        # Check if we're hitting limits
        if self.rate_limit.current_minute_requests >= self.rate_limit.requests_per_minute:
            sleep_time = (self.rate_limit.minute_reset_time - now).total_seconds()
            logger.info(f"Rate limit reached. Sleeping for {sleep_time:.1f} seconds")
            await asyncio.sleep(sleep_time)
        
        if self.rate_limit.current_hour_requests >= self.rate_limit.requests_per_hour:
            sleep_time = (self.rate_limit.hour_reset_time - now).total_seconds()
            logger.info(f"Hourly rate limit reached. Sleeping for {sleep_time:.1f} seconds")
            await asyncio.sleep(sleep_time)

    def _update_rate_limit_counters(self):
        """Update rate limit counters"""
        self.rate_limit.current_minute_requests += 1
        self.rate_limit.current_hour_requests += 1

    async def _process_request_queue(self):
        """Process queued requests (for future use)"""
        self.is_processing_queue = True
        
        while self.is_processing_queue:
            try:
                # This could be used for request queuing in the future
                await asyncio.sleep(1)
            except Exception as e:
                logger.error(f"Error processing request queue: {e}")

    def _validate_bootstrap_data(self, data: Dict[str, Any]) -> bool:
        """Validate bootstrap data structure"""
        required_keys = ['elements', 'events', 'teams', 'element_types']
        
        if not isinstance(data, dict):
            return False
        
        for key in required_keys:
            if key not in data:
                logger.warning(f"Missing key in bootstrap data: {key}")
                return False
            
            if not isinstance(data[key], list):
                logger.warning(f"Invalid type for {key} in bootstrap data")
                return False
        
        # Check if we have reasonable amounts of data
        if len(data['elements']) < 400:  # Expect ~600+ players
            logger.warning("Too few players in bootstrap data")
            return False
        
        if len(data['teams']) != 20:  # Should be exactly 20 teams
            logger.warning("Invalid number of teams in bootstrap data")
            return False
        
        return True

    def get_request_stats(self) -> Dict[str, Any]:
        """Get request statistics"""
        now = datetime.utcnow()
        recent_requests = [
            req for req in self.request_history
            if (now - req['timestamp']).total_seconds() <= 3600  # Last hour
        ]
        
        successful_requests = [req for req in recent_requests if req['status'] == 200]
        failed_requests = [req for req in recent_requests if req['status'] != 200]
        
        return {
            'total_requests_last_hour': len(recent_requests),
            'successful_requests': len(successful_requests),
            'failed_requests': len(failed_requests),
            'success_rate': len(successful_requests) / len(recent_requests) if recent_requests else 0,
            'rate_limit_status': {
                'minute_requests': self.rate_limit.current_minute_requests,
                'hour_requests': self.rate_limit.current_hour_requests,
                'minute_limit': self.rate_limit.requests_per_minute,
                'hour_limit': self.rate_limit.requests_per_hour
            }
        }

    async def cleanup(self):
        """Cleanup resources"""
        try:
            self.is_processing_queue = False
            
            if self.session:
                await self.session.close()
                self.session = None
            
            logger.info("✅ FPL Client cleanup completed")
            
        except Exception as e:
            logger.error(f"Error during FPL Client cleanup: {e}")