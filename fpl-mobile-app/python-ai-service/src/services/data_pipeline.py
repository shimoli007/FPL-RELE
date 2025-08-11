"""
Data Processing Pipeline Service

Handles data collection, processing, and caching for the FPL AI recommendation system.
Integrates with FPL API and provides clean data to ML models.
"""

import logging
import asyncio
import aiohttp
import pandas as pd
import numpy as np
from typing import Dict, List, Optional, Any, Tuple
from datetime import datetime, timedelta
import json
from dataclasses import dataclass
from enum import Enum
import sqlite3
import aiosqlite

from ..models import PriceChange, OwnershipStat, TransferTrend

logger = logging.getLogger(__name__)

class DataSource(Enum):
    """Available data sources"""
    FPL_API = "fpl_api"
    CACHE = "cache"
    DATABASE = "database"

@dataclass
class DataFreshness:
    """Track data freshness"""
    source: str
    last_updated: datetime
    expires_at: datetime
    is_fresh: bool

class DataPipeline:
    """Comprehensive data processing pipeline for FPL data"""

    def __init__(self, fpl_client):
        self.fpl_client = fpl_client
        self.cache = {}
        self.cache_ttl = {}
        self.background_tasks = []
        self.is_running = False
        self.db_path = "data/fpl_cache.db"
        
        # Data refresh intervals (in seconds)
        self.refresh_intervals = {
            'bootstrap_static': 3600,      # 1 hour
            'fixtures': 1800,              # 30 minutes
            'gameweek_live': 300,          # 5 minutes
            'player_summaries': 1800,      # 30 minutes
            'ownership_data': 3600,        # 1 hour
            'price_changes': 1800,         # 30 minutes
            'transfer_trends': 900         # 15 minutes
        }

    async def initialize(self):
        """Initialize the data pipeline"""
        try:
            logger.info("Initializing Data Pipeline...")
            
            # Create database if it doesn't exist
            await self._init_database()
            
            # Load cached data
            await self._load_cache_from_db()
            
            # Initial data fetch
            await self._initial_data_fetch()
            
            logger.info("✅ Data Pipeline initialized successfully")
            
        except Exception as e:
            logger.error(f"Failed to initialize Data Pipeline: {e}")
            raise

    async def _init_database(self):
        """Initialize SQLite database for caching"""
        try:
            async with aiosqlite.connect(self.db_path) as db:
                await db.execute('''
                    CREATE TABLE IF NOT EXISTS data_cache (
                        key TEXT PRIMARY KEY,
                        data TEXT,
                        created_at TIMESTAMP,
                        expires_at TIMESTAMP
                    )
                ''')
                
                await db.execute('''
                    CREATE TABLE IF NOT EXISTS player_history (
                        player_id INTEGER,
                        gameweek INTEGER,
                        data TEXT,
                        created_at TIMESTAMP,
                        PRIMARY KEY (player_id, gameweek)
                    )
                ''')
                
                await db.execute('''
                    CREATE TABLE IF NOT EXISTS price_change_log (
                        player_id INTEGER,
                        old_price REAL,
                        new_price REAL,
                        change_time TIMESTAMP,
                        net_transfers INTEGER
                    )
                ''')
                
                await db.commit()
                logger.info("Database initialized successfully")
                
        except Exception as e:
            logger.error(f"Failed to initialize database: {e}")
            raise

    async def _load_cache_from_db(self):
        """Load cached data from database"""
        try:
            async with aiosqlite.connect(self.db_path) as db:
                async with db.execute(
                    'SELECT key, data, expires_at FROM data_cache WHERE expires_at > ?',
                    (datetime.utcnow(),)
                ) as cursor:
                    async for row in cursor:
                        key, data_json, expires_at = row
                        try:
                            self.cache[key] = json.loads(data_json)
                            self.cache_ttl[key] = datetime.fromisoformat(expires_at)
                        except json.JSONDecodeError:
                            logger.warning(f"Invalid cached data for key: {key}")
                            
            logger.info(f"Loaded {len(self.cache)} items from cache")
            
        except Exception as e:
            logger.error(f"Failed to load cache from database: {e}")

    async def _initial_data_fetch(self):
        """Perform initial data fetch"""
        try:
            # Fetch essential data
            bootstrap_data = await self.get_bootstrap_static()
            fixtures = await self.get_fixtures()
            current_gw = await self.get_current_gameweek()
            
            logger.info("Initial data fetch completed")
            
        except Exception as e:
            logger.error(f"Failed to perform initial data fetch: {e}")

    async def start_background_updates(self):
        """Start background data refresh tasks"""
        if self.is_running:
            logger.warning("Background updates already running")
            return
            
        self.is_running = True
        logger.info("Starting background data updates...")
        
        # Schedule different refresh tasks
        self.background_tasks = [
            asyncio.create_task(self._refresh_bootstrap_data()),
            asyncio.create_task(self._refresh_fixtures()),
            asyncio.create_task(self._refresh_live_data()),
            asyncio.create_task(self._refresh_ownership_data()),
            asyncio.create_task(self._monitor_price_changes()),
            asyncio.create_task(self._track_transfer_trends())
        ]

    async def _refresh_bootstrap_data(self):
        """Background task to refresh bootstrap data"""
        while self.is_running:
            try:
                await self.get_bootstrap_static(force_refresh=True)
                await asyncio.sleep(self.refresh_intervals['bootstrap_static'])
            except Exception as e:
                logger.error(f"Error refreshing bootstrap data: {e}")
                await asyncio.sleep(60)  # Wait 1 minute before retry

    async def _refresh_fixtures(self):
        """Background task to refresh fixtures"""
        while self.is_running:
            try:
                await self.get_fixtures(force_refresh=True)
                await asyncio.sleep(self.refresh_intervals['fixtures'])
            except Exception as e:
                logger.error(f"Error refreshing fixtures: {e}")
                await asyncio.sleep(60)

    async def _refresh_live_data(self):
        """Background task to refresh live gameweek data"""
        while self.is_running:
            try:
                current_gw = await self.get_current_gameweek()
                if current_gw and not current_gw.get('finished', True):
                    await self.get_gameweek_live_data(current_gw['id'], force_refresh=True)
                await asyncio.sleep(self.refresh_intervals['gameweek_live'])
            except Exception as e:
                logger.error(f"Error refreshing live data: {e}")
                await asyncio.sleep(60)

    async def _refresh_ownership_data(self):
        """Background task to refresh ownership data"""
        while self.is_running:
            try:
                await self.get_ownership_stats(force_refresh=True)
                await asyncio.sleep(self.refresh_intervals['ownership_data'])
            except Exception as e:
                logger.error(f"Error refreshing ownership data: {e}")
                await asyncio.sleep(60)

    async def _monitor_price_changes(self):
        """Background task to monitor price changes"""
        while self.is_running:
            try:
                await self._detect_and_log_price_changes()
                await asyncio.sleep(self.refresh_intervals['price_changes'])
            except Exception as e:
                logger.error(f"Error monitoring price changes: {e}")
                await asyncio.sleep(60)

    async def _track_transfer_trends(self):
        """Background task to track transfer trends"""
        while self.is_running:
            try:
                await self.get_transfer_trends(force_refresh=True)
                await asyncio.sleep(self.refresh_intervals['transfer_trends'])
            except Exception as e:
                logger.error(f"Error tracking transfer trends: {e}")
                await asyncio.sleep(60)

    async def get_bootstrap_static(self, force_refresh: bool = False) -> Dict[str, Any]:
        """Get FPL bootstrap static data with caching"""
        cache_key = "bootstrap_static"
        
        if not force_refresh and self._is_cache_valid(cache_key):
            return self.cache[cache_key]
        
        try:
            data = await self.fpl_client.get_bootstrap_static()
            await self._cache_data(cache_key, data, self.refresh_intervals['bootstrap_static'])
            return data
            
        except Exception as e:
            logger.error(f"Error fetching bootstrap static data: {e}")
            return self.cache.get(cache_key, {})

    async def get_fixtures(self, force_refresh: bool = False) -> List[Dict[str, Any]]:
        """Get fixtures data with caching"""
        cache_key = "fixtures"
        
        if not force_refresh and self._is_cache_valid(cache_key):
            return self.cache[cache_key]
        
        try:
            fixtures = await self.fpl_client.get_fixtures()
            await self._cache_data(cache_key, fixtures, self.refresh_intervals['fixtures'])
            return fixtures
            
        except Exception as e:
            logger.error(f"Error fetching fixtures: {e}")
            return self.cache.get(cache_key, [])

    async def get_current_gameweek(self) -> Optional[Dict[str, Any]]:
        """Get current gameweek information"""
        try:
            bootstrap = await self.get_bootstrap_static()
            events = bootstrap.get('events', [])
            
            for event in events:
                if event.get('is_current', False):
                    return event
                    
            # If no current gameweek, get the next one
            for event in events:
                if event.get('is_next', False):
                    return event
                    
            return None
            
        except Exception as e:
            logger.error(f"Error getting current gameweek: {e}")
            return None

    async def get_gameweek_live_data(self, gameweek: int, force_refresh: bool = False) -> Dict[str, Any]:
        """Get live gameweek data"""
        cache_key = f"gameweek_live_{gameweek}"
        
        if not force_refresh and self._is_cache_valid(cache_key):
            return self.cache[cache_key]
        
        try:
            data = await self.fpl_client.get_gameweek_live(gameweek)
            await self._cache_data(cache_key, data, self.refresh_intervals['gameweek_live'])
            return data
            
        except Exception as e:
            logger.error(f"Error fetching gameweek {gameweek} live data: {e}")
            return self.cache.get(cache_key, {})

    async def get_all_players_data(self) -> List[Dict[str, Any]]:
        """Get all players data from bootstrap"""
        try:
            bootstrap = await self.get_bootstrap_static()
            return bootstrap.get('elements', [])
            
        except Exception as e:
            logger.error(f"Error getting all players data: {e}")
            return []

    async def get_player_data(self, player_id: int) -> Optional[Dict[str, Any]]:
        """Get data for specific player"""
        try:
            players = await self.get_all_players_data()
            for player in players:
                if player.get('id') == player_id:
                    return player
            return None
            
        except Exception as e:
            logger.error(f"Error getting player {player_id} data: {e}")
            return None

    async def get_player_history(self, player_id: int, gameweeks: int = 10) -> List[Dict[str, Any]]:
        """Get player history from database"""
        try:
            async with aiosqlite.connect(self.db_path) as db:
                async with db.execute('''
                    SELECT gameweek, data FROM player_history 
                    WHERE player_id = ? 
                    ORDER BY gameweek DESC 
                    LIMIT ?
                ''', (player_id, gameweeks)) as cursor:
                    history = []
                    async for row in cursor:
                        gameweek, data_json = row
                        try:
                            history.append(json.loads(data_json))
                        except json.JSONDecodeError:
                            continue
                    return history
                    
        except Exception as e:
            logger.error(f"Error getting player {player_id} history: {e}")
            return []

    async def get_player_fixtures(self, player_id: int, gameweeks: int = 5) -> List[Dict[str, Any]]:
        """Get upcoming fixtures for a player's team"""
        try:
            player = await self.get_player_data(player_id)
            if not player:
                return []
            
            team_id = player.get('team')
            fixtures = await self.get_fixtures()
            
            # Filter upcoming fixtures for the team
            team_fixtures = []
            for fixture in fixtures:
                if (fixture.get('team_h') == team_id or fixture.get('team_a') == team_id):
                    if not fixture.get('finished', False) and len(team_fixtures) < gameweeks:
                        # Add context about home/away and opponent
                        is_home = fixture.get('team_h') == team_id
                        opponent_id = fixture.get('team_a') if is_home else fixture.get('team_h')
                        
                        fixture_data = {
                            **fixture,
                            'is_home': is_home,
                            'opponent_id': opponent_id,
                            'difficulty': fixture.get('team_h_difficulty' if is_home else 'team_a_difficulty', 3)
                        }
                        team_fixtures.append(fixture_data)
            
            return team_fixtures
            
        except Exception as e:
            logger.error(f"Error getting fixtures for player {player_id}: {e}")
            return []

    async def get_team_fixtures(self, team_id: int, gameweeks: int = 5) -> List[Dict[str, Any]]:
        """Get upcoming fixtures for a team"""
        try:
            fixtures = await self.get_fixtures()
            
            team_fixtures = []
            for fixture in fixtures:
                if (fixture.get('team_h') == team_id or fixture.get('team_a') == team_id):
                    if not fixture.get('finished', False) and len(team_fixtures) < gameweeks:
                        team_fixtures.append(fixture)
            
            return team_fixtures
            
        except Exception as e:
            logger.error(f"Error getting team {team_id} fixtures: {e}")
            return []

    async def get_all_fixtures(self, gameweeks: int = 5) -> List[Dict[str, Any]]:
        """Get all upcoming fixtures"""
        try:
            fixtures = await self.get_fixtures()
            
            # Get current gameweek
            current_gw = await self.get_current_gameweek()
            current_gw_id = current_gw.get('id', 1) if current_gw else 1
            
            # Filter fixtures for next few gameweeks
            upcoming_fixtures = [
                f for f in fixtures
                if not f.get('finished', False) 
                and f.get('event', 0) <= current_gw_id + gameweeks
            ]
            
            return upcoming_fixtures
            
        except Exception as e:
            logger.error(f"Error getting all fixtures: {e}")
            return []

    async def get_historical_player_data(self, limit: int = 1000) -> List[Dict[str, Any]]:
        """Get historical player data for ML training"""
        try:
            async with aiosqlite.connect(self.db_path) as db:
                async with db.execute('''
                    SELECT data FROM player_history 
                    ORDER BY created_at DESC 
                    LIMIT ?
                ''', (limit,)) as cursor:
                    historical_data = []
                    async for row in cursor:
                        data_json, = row
                        try:
                            historical_data.append(json.loads(data_json))
                        except json.JSONDecodeError:
                            continue
                    return historical_data
                    
        except Exception as e:
            logger.error(f"Error getting historical player data: {e}")
            return []

    async def get_historical_fixture_data(self) -> List[Dict[str, Any]]:
        """Get historical fixture data"""
        try:
            fixtures = await self.get_fixtures()
            # Return only finished fixtures
            return [f for f in fixtures if f.get('finished', False)]
            
        except Exception as e:
            logger.error(f"Error getting historical fixture data: {e}")
            return []

    async def get_team_data(self, team_id: int) -> Dict[str, Any]:
        """Get team data from bootstrap"""
        try:
            bootstrap = await self.get_bootstrap_static()
            teams = bootstrap.get('teams', [])
            
            for team in teams:
                if team.get('id') == team_id:
                    return team
            return {}
            
        except Exception as e:
            logger.error(f"Error getting team {team_id} data: {e}")
            return {}

    async def get_team_strength(self, team_id: int) -> Dict[str, float]:
        """Get team strength ratings"""
        try:
            team_data = await self.get_team_data(team_id)
            
            return {
                'overall': (team_data.get('strength_overall_home', 3) + 
                           team_data.get('strength_overall_away', 3)) / 2,
                'attack_home': team_data.get('strength_attack_home', 3),
                'attack_away': team_data.get('strength_attack_away', 3),
                'defence_home': team_data.get('strength_defence_home', 3),
                'defence_away': team_data.get('strength_defence_away', 3)
            }
            
        except Exception as e:
            logger.error(f"Error getting team {team_id} strength: {e}")
            return {'overall': 3, 'attack_home': 3, 'attack_away': 3, 'defence_home': 3, 'defence_away': 3}

    async def get_ownership_stats(self, gameweek: Optional[int] = None, force_refresh: bool = False) -> List[OwnershipStat]:
        """Get ownership statistics"""
        cache_key = f"ownership_stats_{gameweek or 'current'}"
        
        if not force_refresh and self._is_cache_valid(cache_key):
            return self.cache[cache_key]
        
        try:
            players = await self.get_all_players_data()
            stats = []
            
            for player in players:
                stat = OwnershipStat(
                    player_id=player.get('id'),
                    name=player.get('web_name', ''),
                    position=self._map_position(player.get('element_type')),
                    team=player.get('team_short_name', ''),
                    ownership_percentage=float(player.get('selected_by_percent', 0)),
                    selected_by_percent=float(player.get('selected_by_percent', 0)),
                    transfers_in=player.get('transfers_in_event', 0),
                    transfers_out=player.get('transfers_out_event', 0),
                    net_transfers=player.get('transfers_in_event', 0) - player.get('transfers_out_event', 0),
                    ownership_trend=self._determine_ownership_trend(player)
                )
                stats.append(stat)
            
            await self._cache_data(cache_key, stats, self.refresh_intervals['ownership_data'])
            return stats
            
        except Exception as e:
            logger.error(f"Error getting ownership stats: {e}")
            return []

    async def get_price_changes_with_predictions(self) -> Dict[str, Any]:
        """Get recent price changes with predictions"""
        try:
            # Get recent price changes from database
            recent_changes = await self._get_recent_price_changes()
            
            # Get current players data for predictions
            players = await self.get_all_players_data()
            predicted_changes = await self._predict_price_changes(players)
            
            return {
                'recent_changes': recent_changes,
                'predicted_changes': predicted_changes,
                'last_updated': datetime.utcnow().isoformat()
            }
            
        except Exception as e:
            logger.error(f"Error getting price changes: {e}")
            return {'recent_changes': [], 'predicted_changes': []}

    async def get_transfer_trends(self, timeframe: str = "24h", force_refresh: bool = False) -> List[TransferTrend]:
        """Get transfer trends data"""
        cache_key = f"transfer_trends_{timeframe}"
        
        if not force_refresh and self._is_cache_valid(cache_key):
            return self.cache[cache_key]
        
        try:
            players = await self.get_all_players_data()
            trends = []
            
            for player in players:
                transfers_in = player.get('transfers_in_event', 0)
                transfers_out = player.get('transfers_out_event', 0)
                net_transfers = transfers_in - transfers_out
                
                trend = TransferTrend(
                    player_id=player.get('id'),
                    name=player.get('web_name', ''),
                    position=self._map_position(player.get('element_type')),
                    team=player.get('team_short_name', ''),
                    transfers_in_24h=transfers_in,
                    transfers_out_24h=transfers_out,
                    net_transfers_24h=net_transfers,
                    transfers_in_gw=transfers_in,  # Simplified - same as 24h
                    transfers_out_gw=transfers_out,
                    net_transfers_gw=net_transfers,
                    trend_direction=self._determine_transfer_trend(net_transfers),
                    momentum_score=min(100, abs(net_transfers) / 1000)  # Simplified momentum
                )
                trends.append(trend)
            
            # Sort by net transfers
            trends.sort(key=lambda x: x.net_transfers_24h, reverse=True)
            
            await self._cache_data(cache_key, trends, self.refresh_intervals['transfer_trends'])
            return trends
            
        except Exception as e:
            logger.error(f"Error getting transfer trends: {e}")
            return []

    async def refresh_all_data(self):
        """Force refresh all cached data"""
        try:
            logger.info("Refreshing all data...")
            
            tasks = [
                self.get_bootstrap_static(force_refresh=True),
                self.get_fixtures(force_refresh=True),
                self.get_ownership_stats(force_refresh=True),
                self.get_transfer_trends(force_refresh=True)
            ]
            
            await asyncio.gather(*tasks, return_exceptions=True)
            logger.info("✅ All data refreshed")
            
        except Exception as e:
            logger.error(f"Error refreshing all data: {e}")

    # Helper methods

    def _is_cache_valid(self, key: str) -> bool:
        """Check if cached data is still valid"""
        if key not in self.cache:
            return False
        
        if key not in self.cache_ttl:
            return False
        
        return datetime.utcnow() < self.cache_ttl[key]

    async def _cache_data(self, key: str, data: Any, ttl_seconds: int):
        """Cache data with TTL"""
        self.cache[key] = data
        expires_at = datetime.utcnow() + timedelta(seconds=ttl_seconds)
        self.cache_ttl[key] = expires_at
        
        # Save to database
        try:
            async with aiosqlite.connect(self.db_path) as db:
                await db.execute('''
                    INSERT OR REPLACE INTO data_cache (key, data, created_at, expires_at)
                    VALUES (?, ?, ?, ?)
                ''', (key, json.dumps(data, default=str), datetime.utcnow(), expires_at))
                await db.commit()
        except Exception as e:
            logger.warning(f"Failed to save cache to database: {e}")

    def _map_position(self, element_type: int) -> str:
        """Map element type to position string"""
        mapping = {1: 'GKP', 2: 'DEF', 3: 'MID', 4: 'FWD'}
        return mapping.get(element_type, 'MID')

    def _determine_ownership_trend(self, player: Dict) -> str:
        """Determine ownership trend based on transfers"""
        net_transfers = player.get('transfers_in_event', 0) - player.get('transfers_out_event', 0)
        
        if net_transfers > 1000:
            return 'rising'
        elif net_transfers < -1000:
            return 'falling'
        else:
            return 'stable'

    def _determine_transfer_trend(self, net_transfers: int) -> str:
        """Determine transfer trend direction"""
        if net_transfers > 500:
            return 'rising'
        elif net_transfers < -500:
            return 'falling'
        else:
            return 'stable'

    async def _detect_and_log_price_changes(self):
        """Detect and log price changes"""
        try:
            players = await self.get_all_players_data()
            
            async with aiosqlite.connect(self.db_path) as db:
                for player in players:
                    player_id = player.get('id')
                    current_price = player.get('now_cost', 0) / 10.0  # Convert to millions
                    
                    # Check if we have a previous price record
                    async with db.execute(
                        'SELECT new_price FROM price_change_log WHERE player_id = ? ORDER BY change_time DESC LIMIT 1',
                        (player_id,)
                    ) as cursor:
                        row = await cursor.fetchone()
                        previous_price = row[0] if row else current_price
                    
                    # If price changed, log it
                    if abs(current_price - previous_price) > 0.01:  # More than £0.01 change
                        await db.execute('''
                            INSERT INTO price_change_log (player_id, old_price, new_price, change_time, net_transfers)
                            VALUES (?, ?, ?, ?, ?)
                        ''', (
                            player_id,
                            previous_price,
                            current_price,
                            datetime.utcnow(),
                            player.get('transfers_in_event', 0) - player.get('transfers_out_event', 0)
                        ))
                
                await db.commit()
                
        except Exception as e:
            logger.error(f"Error detecting price changes: {e}")

    async def _get_recent_price_changes(self, hours: int = 24) -> List[PriceChange]:
        """Get recent price changes from database"""
        try:
            since_time = datetime.utcnow() - timedelta(hours=hours)
            
            async with aiosqlite.connect(self.db_path) as db:
                async with db.execute('''
                    SELECT player_id, old_price, new_price, change_time, net_transfers
                    FROM price_change_log 
                    WHERE change_time > ?
                    ORDER BY change_time DESC
                ''', (since_time,)) as cursor:
                    changes = []
                    async for row in cursor:
                        player_id, old_price, new_price, change_time, net_transfers = row
                        
                        # Get player info
                        player = await self.get_player_data(player_id)
                        if player:
                            change = PriceChange(
                                player_id=player_id,
                                name=player.get('web_name', ''),
                                position=self._map_position(player.get('element_type')),
                                team=player.get('team_short_name', ''),
                                current_price=new_price,
                                price_change=new_price - old_price,
                                predicted_next_change=None,  # Could implement prediction
                                change_probability=None,
                                net_transfers=net_transfers,
                                ownership_percentage=float(player.get('selected_by_percent', 0))
                            )
                            changes.append(change)
                    
                    return changes
                    
        except Exception as e:
            logger.error(f"Error getting recent price changes: {e}")
            return []

    async def _predict_price_changes(self, players: List[Dict]) -> List[PriceChange]:
        """Predict upcoming price changes based on transfer activity"""
        predictions = []
        
        try:
            for player in players:
                net_transfers = player.get('transfers_in_event', 0) - player.get('transfers_out_event', 0)
                current_price = player.get('now_cost', 0) / 10.0
                
                # Simple prediction based on net transfers
                change_probability = 0.0
                predicted_change = 0.0
                
                if net_transfers > 2000:  # High positive transfers
                    change_probability = 0.7
                    predicted_change = 0.1
                elif net_transfers < -2000:  # High negative transfers
                    change_probability = 0.7
                    predicted_change = -0.1
                elif abs(net_transfers) > 1000:
                    change_probability = 0.3
                    predicted_change = 0.1 if net_transfers > 0 else -0.1
                
                if change_probability > 0:
                    prediction = PriceChange(
                        player_id=player.get('id'),
                        name=player.get('web_name', ''),
                        position=self._map_position(player.get('element_type')),
                        team=player.get('team_short_name', ''),
                        current_price=current_price,
                        price_change=0.0,  # No actual change yet
                        predicted_next_change=predicted_change,
                        change_probability=change_probability,
                        net_transfers=net_transfers,
                        ownership_percentage=float(player.get('selected_by_percent', 0))
                    )
                    predictions.append(prediction)
            
            # Sort by change probability
            predictions.sort(key=lambda x: x.change_probability, reverse=True)
            return predictions[:20]  # Top 20 predictions
            
        except Exception as e:
            logger.error(f"Error predicting price changes: {e}")
            return []

    async def cleanup(self):
        """Cleanup resources"""
        try:
            self.is_running = False
            
            # Cancel background tasks
            for task in self.background_tasks:
                if not task.done():
                    task.cancel()
            
            # Wait for tasks to complete
            if self.background_tasks:
                await asyncio.gather(*self.background_tasks, return_exceptions=True)
            
            logger.info("✅ Data Pipeline cleanup completed")
            
        except Exception as e:
            logger.error(f"Error during cleanup: {e}")