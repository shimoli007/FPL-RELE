#!/bin/bash

set -e

# Database backup script for FPL Mobile App
# Usage: ./backup-database.sh [backup_name]

# Configuration
DB_NAME=${DB_NAME:-"fpl_mobile_app"}
DB_USER=${DB_USER:-"fpl_user"}
DB_HOST=${DB_HOST:-"localhost"}
DB_PORT=${DB_PORT:-"5432"}
BACKUP_DIR="./backend/src/database/backup"
TIMESTAMP=$(date +"%Y%m%d_%H%M%S")
BACKUP_NAME=${1:-"fpl_backup_${TIMESTAMP}"}

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Logging function
log() {
    echo -e "${GREEN}[$(date +'%Y-%m-%d %H:%M:%S')]${NC} $1"
}

error() {
    echo -e "${RED}[$(date +'%Y-%m-%d %H:%M:%S')] ERROR:${NC} $1" >&2
}

warning() {
    echo -e "${YELLOW}[$(date +'%Y-%m-%d %H:%M:%S')] WARNING:${NC} $1"
}

# Check if PostgreSQL client is installed
check_dependencies() {
    if ! command -v pg_dump &> /dev/null; then
        error "pg_dump could not be found. Please install PostgreSQL client tools."
        exit 1
    fi
    
    if ! command -v gzip &> /dev/null; then
        warning "gzip not found. Backups will not be compressed."
    fi
}

# Create backup directory if it doesn't exist
create_backup_dir() {
    if [ ! -d "$BACKUP_DIR" ]; then
        log "Creating backup directory: $BACKUP_DIR"
        mkdir -p "$BACKUP_DIR"
    fi
}

# Test database connection
test_connection() {
    log "Testing database connection..."
    if ! pg_isready -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -d "$DB_NAME" &> /dev/null; then
        error "Cannot connect to database. Please check your connection settings."
        exit 1
    fi
    log "Database connection successful"
}

# Create full database backup
backup_full() {
    local backup_file="${BACKUP_DIR}/${BACKUP_NAME}_full.sql"
    
    log "Creating full database backup..."
    log "Database: $DB_NAME"
    log "Host: $DB_HOST:$DB_PORT"
    log "User: $DB_USER"
    log "Backup file: $backup_file"
    
    # Create backup with pg_dump
    if pg_dump -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" \
        --verbose --clean --if-exists --create \
        --format=plain --encoding=UTF8 \
        "$DB_NAME" > "$backup_file"; then
        
        log "Full backup created successfully"
        
        # Compress if gzip is available
        if command -v gzip &> /dev/null; then
            log "Compressing backup..."
            gzip "$backup_file"
            backup_file="${backup_file}.gz"
            log "Backup compressed: $backup_file"
        fi
        
        # Display file size
        local file_size=$(du -h "$backup_file" | cut -f1)
        log "Backup size: $file_size"
        
    else
        error "Full backup failed"
        exit 1
    fi
}

# Create schema-only backup
backup_schema() {
    local backup_file="${BACKUP_DIR}/${BACKUP_NAME}_schema.sql"
    
    log "Creating schema-only backup..."
    
    if pg_dump -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" \
        --verbose --clean --if-exists --create \
        --schema-only --format=plain --encoding=UTF8 \
        "$DB_NAME" > "$backup_file"; then
        
        log "Schema backup created successfully: $backup_file"
        
        if command -v gzip &> /dev/null; then
            gzip "$backup_file"
            log "Schema backup compressed: ${backup_file}.gz"
        fi
    else
        error "Schema backup failed"
        exit 1
    fi
}

# Create data-only backup
backup_data() {
    local backup_file="${BACKUP_DIR}/${BACKUP_NAME}_data.sql"
    
    log "Creating data-only backup..."
    
    if pg_dump -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" \
        --verbose --data-only --format=plain --encoding=UTF8 \
        --disable-triggers --column-inserts \
        "$DB_NAME" > "$backup_file"; then
        
        log "Data backup created successfully: $backup_file"
        
        if command -v gzip &> /dev/null; then
            gzip "$backup_file"
            log "Data backup compressed: ${backup_file}.gz"
        fi
    else
        error "Data backup failed"
        exit 1
    fi
}

# Create custom format backup (for faster restore)
backup_custom() {
    local backup_file="${BACKUP_DIR}/${BACKUP_NAME}_custom.dump"
    
    log "Creating custom format backup..."
    
    if pg_dump -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" \
        --verbose --clean --if-exists --create \
        --format=custom --compress=9 \
        "$DB_NAME" > "$backup_file"; then
        
        log "Custom format backup created successfully: $backup_file"
        
        local file_size=$(du -h "$backup_file" | cut -f1)
        log "Backup size: $file_size"
    else
        error "Custom format backup failed"
        exit 1
    fi
}

# Backup specific tables
backup_tables() {
    local tables="$1"
    local backup_file="${BACKUP_DIR}/${BACKUP_NAME}_tables.sql"
    
    log "Creating backup for specific tables: $tables"
    
    if pg_dump -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" \
        --verbose --data-only --format=plain --encoding=UTF8 \
        --table="$tables" \
        "$DB_NAME" > "$backup_file"; then
        
        log "Table backup created successfully: $backup_file"
        
        if command -v gzip &> /dev/null; then
            gzip "$backup_file"
            log "Table backup compressed: ${backup_file}.gz"
        fi
    else
        error "Table backup failed"
        exit 1
    fi
}

# Clean old backups (keep last 10)
cleanup_old_backups() {
    log "Cleaning up old backups (keeping last 10)..."
    
    cd "$BACKUP_DIR"
    
    # Remove old full backups
    ls -t fpl_backup_*_full.sql* 2>/dev/null | tail -n +11 | xargs -r rm -f
    
    # Remove old schema backups
    ls -t fpl_backup_*_schema.sql* 2>/dev/null | tail -n +11 | xargs -r rm -f
    
    # Remove old data backups
    ls -t fpl_backup_*_data.sql* 2>/dev/null | tail -n +11 | xargs -r rm -f
    
    # Remove old custom backups
    ls -t fpl_backup_*_custom.dump 2>/dev/null | tail -n +11 | xargs -r rm -f
    
    log "Cleanup completed"
}

# List existing backups
list_backups() {
    log "Existing backups in $BACKUP_DIR:"
    echo
    
    if [ ! -d "$BACKUP_DIR" ] || [ -z "$(ls -A $BACKUP_DIR 2>/dev/null)" ]; then
        echo "No backups found"
        return
    fi
    
    echo "Full Backups:"
    ls -lh "$BACKUP_DIR"/fpl_backup_*_full.sql* 2>/dev/null | awk '{print $9, $5, $6, $7, $8}' || echo "None"
    
    echo
    echo "Schema Backups:"
    ls -lh "$BACKUP_DIR"/fpl_backup_*_schema.sql* 2>/dev/null | awk '{print $9, $5, $6, $7, $8}' || echo "None"
    
    echo
    echo "Data Backups:"
    ls -lh "$BACKUP_DIR"/fpl_backup_*_data.sql* 2>/dev/null | awk '{print $9, $5, $6, $7, $8}' || echo "None"
    
    echo
    echo "Custom Format Backups:"
    ls -lh "$BACKUP_DIR"/fpl_backup_*_custom.dump 2>/dev/null | awk '{print $9, $5, $6, $7, $8}' || echo "None"
}

# Show usage information
show_usage() {
    echo "Usage: $0 [OPTIONS] [backup_name]"
    echo
    echo "Options:"
    echo "  --full      Create full database backup (default)"
    echo "  --schema    Create schema-only backup"
    echo "  --data      Create data-only backup"  
    echo "  --custom    Create custom format backup"
    echo "  --all       Create all backup types"
    echo "  --tables    Create backup for specific tables"
    echo "  --list      List existing backups"
    echo "  --cleanup   Remove old backups"
    echo "  --help      Show this help message"
    echo
    echo "Examples:"
    echo "  $0                          # Create full backup with timestamp"
    echo "  $0 my_backup                # Create full backup with custom name"
    echo "  $0 --schema my_schema       # Create schema backup"
    echo "  $0 --all production_backup  # Create all backup types"
    echo "  $0 --tables 'users,leagues' # Backup specific tables"
    echo "  $0 --list                   # List all backups"
}

# Main execution
main() {
    local backup_type="full"
    local specific_tables=""
    
    # Parse command line arguments
    while [[ $# -gt 0 ]]; do
        case $1 in
            --full)
                backup_type="full"
                shift
                ;;
            --schema)
                backup_type="schema"
                shift
                ;;
            --data)
                backup_type="data"
                shift
                ;;
            --custom)
                backup_type="custom"
                shift
                ;;
            --all)
                backup_type="all"
                shift
                ;;
            --tables)
                backup_type="tables"
                specific_tables="$2"
                shift 2
                ;;
            --list)
                create_backup_dir
                list_backups
                exit 0
                ;;
            --cleanup)
                create_backup_dir
                cleanup_old_backups
                exit 0
                ;;
            --help)
                show_usage
                exit 0
                ;;
            -*)
                error "Unknown option: $1"
                show_usage
                exit 1
                ;;
            *)
                BACKUP_NAME="$1"
                shift
                ;;
        esac
    done
    
    # Run pre-checks
    check_dependencies
    create_backup_dir
    test_connection
    
    # Execute backup based on type
    case $backup_type in
        full)
            backup_full
            ;;
        schema)
            backup_schema
            ;;
        data)
            backup_data
            ;;
        custom)
            backup_custom
            ;;
        all)
            backup_full
            backup_schema
            backup_data
            backup_custom
            ;;
        tables)
            if [ -z "$specific_tables" ]; then
                error "No tables specified for table backup"
                exit 1
            fi
            backup_tables "$specific_tables"
            ;;
    esac
    
    # Cleanup old backups
    cleanup_old_backups
    
    log "Backup process completed successfully!"
}

# Execute main function with all arguments
main "$@"