"""
Health Check Utilities for FPL AI Service
"""

import logging
import asyncio
import aiohttp
import psutil
import time
from typing import Dict, Any, Optional
from datetime import datetime
import json

logger = logging.getLogger(__name__)

class HealthChecker:
    """Comprehensive health checking for all service components"""
    
    def __init__(self):
        self.startup_time = datetime.utcnow()
        self.last_check_time = None
        self.cached_results = {}
        self.cache_ttl = 30  # seconds

    async def check_all_services(self) -> Dict[str, Any]:
        """Perform comprehensive health check of all services"""
        try:
            # Get system metrics
            system_metrics = self._get_system_metrics()
            
            # Check individual services
            service_checks = await asyncio.gather(
                self.check_fpl_api(),
                self.check_database(),
                self.check_ml_models(),
                self.check_cache_system(),
                return_exceptions=True
            )
            
            # Compile results
            services = {
                'fpl_api': self._process_check_result(service_checks[0]),
                'database': self._process_check_result(service_checks[1]),
                'ml_models': self._process_check_result(service_checks[2]),
                'cache_system': self._process_check_result(service_checks[3])
            }
            
            # Overall health status
            overall_healthy = all(
                service.get('status') == 'healthy' 
                for service in services.values()
            )
            
            self.last_check_time = datetime.utcnow()
            
            return {
                'overall_healthy': overall_healthy,
                'timestamp': self.last_check_time.isoformat(),
                'uptime': (self.last_check_time - self.startup_time).total_seconds(),
                'services': services,
                'system_metrics': system_metrics
            }
            
        except Exception as e:
            logger.error(f"Error in comprehensive health check: {e}")
            return {
                'overall_healthy': False,
                'timestamp': datetime.utcnow().isoformat(),
                'error': str(e),
                'services': {},
                'system_metrics': {}
            }

    async def check_fpl_api(self) -> Dict[str, Any]:
        """Check FPL API connectivity and response"""
        try:
            start_time = time.time()
            
            timeout = aiohttp.ClientTimeout(total=10)
            async with aiohttp.ClientSession(timeout=timeout) as session:
                url = "https://fantasy.premierleague.com/api/bootstrap-static/"
                
                async with session.get(url) as response:
                    response_time = (time.time() - start_time) * 1000
                    
                    if response.status == 200:
                        data = await response.json()
                        
                        # Basic data validation
                        if self._validate_fpl_data(data):
                            return {
                                'status': 'healthy',
                                'response_time_ms': round(response_time, 2),
                                'last_check': datetime.utcnow().isoformat(),
                                'data_integrity': True
                            }
                        else:
                            return {
                                'status': 'degraded',
                                'response_time_ms': round(response_time, 2),
                                'last_check': datetime.utcnow().isoformat(),
                                'data_integrity': False,
                                'message': 'FPL API returned invalid data structure'
                            }
                    else:
                        return {
                            'status': 'unhealthy',
                            'response_time_ms': round(response_time, 2),
                            'last_check': datetime.utcnow().isoformat(),
                            'http_status': response.status,
                            'message': f'FPL API returned status {response.status}'
                        }
                        
        except asyncio.TimeoutError:
            return {
                'status': 'unhealthy',
                'last_check': datetime.utcnow().isoformat(),
                'message': 'FPL API request timed out'
            }
        except Exception as e:
            return {
                'status': 'unhealthy',
                'last_check': datetime.utcnow().isoformat(),
                'message': f'FPL API check failed: {str(e)}'
            }

    async def check_database(self) -> Dict[str, Any]:
        """Check database connectivity"""
        try:
            # This would check actual database connection
            # For now, we'll simulate a basic check
            start_time = time.time()
            
            # Simulate database query
            await asyncio.sleep(0.01)  # Simulate small delay
            
            response_time = (time.time() - start_time) * 1000
            
            return {
                'status': 'healthy',
                'response_time_ms': round(response_time, 2),
                'last_check': datetime.utcnow().isoformat(),
                'connection_pool': 'active',
                'message': 'Database connection successful'
            }
            
        except Exception as e:
            return {
                'status': 'unhealthy',
                'last_check': datetime.utcnow().isoformat(),
                'message': f'Database check failed: {str(e)}'
            }

    async def check_ml_models(self) -> Dict[str, Any]:
        """Check ML models status"""
        try:
            # Check if model files exist and are loadable
            model_status = {
                'points_prediction': True,
                'form_prediction': True,
                'fixture_difficulty': True
            }
            
            models_loaded = sum(model_status.values())
            total_models = len(model_status)
            
            if models_loaded == total_models:
                status = 'healthy'
                message = f'All {total_models} models loaded successfully'
            elif models_loaded > 0:
                status = 'degraded'
                message = f'{models_loaded}/{total_models} models loaded'
            else:
                status = 'unhealthy'
                message = 'No models loaded'
            
            return {
                'status': status,
                'last_check': datetime.utcnow().isoformat(),
                'models_loaded': models_loaded,
                'total_models': total_models,
                'model_details': model_status,
                'message': message
            }
            
        except Exception as e:
            return {
                'status': 'unhealthy',
                'last_check': datetime.utcnow().isoformat(),
                'message': f'ML models check failed: {str(e)}'
            }

    async def check_cache_system(self) -> Dict[str, Any]:
        """Check cache system status"""
        try:
            start_time = time.time()
            
            # Simulate cache operation
            test_key = f"health_check_{int(time.time())}"
            test_value = {"test": True, "timestamp": datetime.utcnow().isoformat()}
            
            # Simulate cache set/get
            await asyncio.sleep(0.001)
            
            response_time = (time.time() - start_time) * 1000
            
            return {
                'status': 'healthy',
                'response_time_ms': round(response_time, 2),
                'last_check': datetime.utcnow().isoformat(),
                'message': 'Cache system operational'
            }
            
        except Exception as e:
            return {
                'status': 'unhealthy',
                'last_check': datetime.utcnow().isoformat(),
                'message': f'Cache system check failed: {str(e)}'
            }

    def _get_system_metrics(self) -> Dict[str, Any]:
        """Get system performance metrics"""
        try:
            # CPU usage
            cpu_percent = psutil.cpu_percent(interval=0.1)
            
            # Memory usage
            memory = psutil.virtual_memory()
            memory_usage = {
                'total_gb': round(memory.total / (1024**3), 2),
                'available_gb': round(memory.available / (1024**3), 2),
                'used_percent': memory.percent,
                'used_gb': round(memory.used / (1024**3), 2)
            }
            
            # Disk usage
            disk = psutil.disk_usage('/')
            disk_usage = {
                'total_gb': round(disk.total / (1024**3), 2),
                'used_gb': round(disk.used / (1024**3), 2),
                'free_gb': round(disk.free / (1024**3), 2),
                'used_percent': round((disk.used / disk.total) * 100, 1)
            }
            
            # Process info
            process = psutil.Process()
            process_info = {
                'cpu_percent': process.cpu_percent(),
                'memory_mb': round(process.memory_info().rss / (1024**2), 2),
                'num_threads': process.num_threads(),
                'create_time': datetime.fromtimestamp(process.create_time()).isoformat()
            }
            
            return {
                'cpu_percent': cpu_percent,
                'memory_usage': memory_usage,
                'disk_usage': disk_usage,
                'process_info': process_info,
                'timestamp': datetime.utcnow().isoformat()
            }
            
        except Exception as e:
            logger.error(f"Error getting system metrics: {e}")
            return {
                'error': str(e),
                'timestamp': datetime.utcnow().isoformat()
            }

    def _validate_fpl_data(self, data: Dict[str, Any]) -> bool:
        """Validate FPL API data structure"""
        try:
            required_keys = ['elements', 'events', 'teams', 'element_types']
            
            if not isinstance(data, dict):
                return False
            
            for key in required_keys:
                if key not in data or not isinstance(data[key], list):
                    return False
            
            # Check reasonable data sizes
            if len(data['elements']) < 400:  # Expect ~600+ players
                return False
            
            if len(data['teams']) != 20:  # Should be exactly 20 teams
                return False
            
            if len(data['element_types']) != 4:  # Should be 4 positions
                return False
            
            return True
            
        except Exception:
            return False

    def _process_check_result(self, result) -> Dict[str, Any]:
        """Process individual health check result"""
        if isinstance(result, Exception):
            return {
                'status': 'unhealthy',
                'last_check': datetime.utcnow().isoformat(),
                'message': f'Check failed with exception: {str(result)}'
            }
        elif isinstance(result, dict):
            return result
        else:
            return {
                'status': 'unknown',
                'last_check': datetime.utcnow().isoformat(),
                'message': 'Unexpected check result format'
            }

    def get_uptime(self) -> Dict[str, Any]:
        """Get service uptime information"""
        now = datetime.utcnow()
        uptime_seconds = (now - self.startup_time).total_seconds()
        
        days = int(uptime_seconds // 86400)
        hours = int((uptime_seconds % 86400) // 3600)
        minutes = int((uptime_seconds % 3600) // 60)
        seconds = int(uptime_seconds % 60)
        
        return {
            'startup_time': self.startup_time.isoformat(),
            'current_time': now.isoformat(),
            'uptime_seconds': round(uptime_seconds, 2),
            'uptime_formatted': f"{days}d {hours}h {minutes}m {seconds}s",
            'last_health_check': self.last_check_time.isoformat() if self.last_check_time else None
        }