#!/bin/bash

set -e

# Database restore script for FPL Mobile App
# Usage: ./restore-database.sh [backup_file]

# Configuration
DB_NAME=${DB_NAME:-"fpl_mobile_app"}
DB_USER=${DB_USER:-"fpl_user"}
DB_HOST=${DB_HOST:-"localhost"}
DB_PORT=${DB_PORT:-"5432"}
BACKUP_DIR="./backend/src/database/backup"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Logging functions
log() {
    echo -e "${GREEN}[$(date +'%Y-%m-%d %H:%M:%S')]${NC} $1"
}

error() {
    echo -e "${RED}[$(date +'%Y-%m-%d %H:%M:%S')] ERROR:${NC} $1" >&2
}

warning() {
    echo -e "${YELLOW}[$(date +'%Y-%m-%d %H:%M:%S')] WARNING:${NC} $1"
}

info() {
    echo -e "${BLUE}[$(date +'%Y-%m-%d %H:%M:%S')] INFO:${NC} $1"
}

# Check dependencies
check_dependencies() {
    if ! command -v psql &> /dev/null; then
        error "psql could not be found. Please install PostgreSQL client tools."
        exit 1
    fi
    
    if ! command -v pg_restore &> /dev/null; then
        error "pg_restore could not be found. Please install PostgreSQL client tools."
        exit 1
    fi
}

# Test database connection
test_connection() {
    log "Testing database connection..."
    if ! pg_isready -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -d "postgres" &> /dev/null; then
        error "Cannot connect to PostgreSQL server. Please check your connection settings."
        exit 1
    fi
    log "Database connection successful"
}

# Check if database exists
database_exists() {
    psql -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -d "postgres" \
        -tAc "SELECT 1 FROM pg_database WHERE datname='$DB_NAME'" | grep -q 1
}

# Create database if it doesn't exist
create_database() {
    log "Creating database: $DB_NAME"
    psql -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -d "postgres" \
        -c "CREATE DATABASE \"$DB_NAME\" WITH ENCODING 'UTF8';"
}

# Drop database (with confirmation)
drop_database() {
    warning "This will completely drop the database: $DB_NAME"
    read -p "Are you sure you want to continue? (yes/no): " confirm
    
    if [ "$confirm" = "yes" ]; then
        log "Dropping database: $DB_NAME"
        psql -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -d "postgres" \
            -c "DROP DATABASE IF EXISTS \"$DB_NAME\";"
    else
        log "Database drop cancelled"
        exit 0
    fi
}

# Get backup file info
get_backup_info() {
    local backup_file="$1"
    
    echo "Backup file information:"
    echo "  File: $backup_file"
    echo "  Size: $(du -h "$backup_file" | cut -f1)"
    echo "  Modified: $(stat -c %y "$backup_file" 2>/dev/null || stat -f "%Sm" "$backup_file")"
    
    # Try to determine backup type
    if [[ "$backup_file" == *.dump ]]; then
        echo "  Type: Custom format (pg_dump)"
    elif [[ "$backup_file" == *schema*.sql* ]]; then
        echo "  Type: Schema-only SQL"
    elif [[ "$backup_file" == *data*.sql* ]]; then
        echo "  Type: Data-only SQL"
    elif [[ "$backup_file" == *.sql* ]]; then
        echo "  Type: Full SQL dump"
    else
        echo "  Type: Unknown"
    fi
}

# Restore from SQL file
restore_sql() {
    local backup_file="$1"
    local temp_file=""
    
    # Handle compressed files
    if [[ "$backup_file" == *.gz ]]; then
        log "Decompressing backup file..."
        temp_file="/tmp/fpl_restore_$(date +%s).sql"
        gunzip -c "$backup_file" > "$temp_file"
        backup_file="$temp_file"
    fi
    
    log "Restoring from SQL file: $backup_file"
    
    # Create database if it doesn't exist (for full backups that include CREATE DATABASE)
    if ! database_exists; then
        if grep -q "CREATE DATABASE" "$backup_file" 2>/dev/null; then
            log "Full backup detected, restoring to postgres database first"
            psql -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -d "postgres" -f "$backup_file"
        else
            create_database
            psql -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -d "$DB_NAME" -f "$backup_file"
        fi
    else
        psql -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -d "$DB_NAME" -f "$backup_file"
    fi
    
    # Clean up temp file
    if [ -n "$temp_file" ] && [ -f "$temp_file" ]; then
        rm "$temp_file"
    fi
    
    log "SQL restore completed successfully"
}

# Restore from custom format
restore_custom() {
    local backup_file="$1"
    
    log "Restoring from custom format: $backup_file"
    
    # Create database if it doesn't exist
    if ! database_exists; then
        create_database
    fi
    
    # Use pg_restore for custom format
    pg_restore -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" \
        --verbose --clean --if-exists \
        --dbname="$DB_NAME" \
        "$backup_file"
    
    log "Custom format restore completed successfully"
}

# Restore schema only
restore_schema_only() {
    local backup_file="$1"
    
    log "Performing schema-only restore..."
    
    if ! database_exists; then
        create_database
    fi
    
    if [[ "$backup_file" == *.dump ]]; then
        pg_restore -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" \
            --verbose --clean --if-exists --schema-only \
            --dbname="$DB_NAME" \
            "$backup_file"
    else
        restore_sql "$backup_file"
    fi
    
    log "Schema-only restore completed"
}

# Restore data only
restore_data_only() {
    local backup_file="$1"
    
    log "Performing data-only restore..."
    
    if ! database_exists; then
        error "Database does not exist. Cannot perform data-only restore."
        error "Please restore schema first or use full restore."
        exit 1
    fi
    
    if [[ "$backup_file" == *.dump ]]; then
        pg_restore -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" \
            --verbose --data-only --disable-triggers \
            --dbname="$DB_NAME" \
            "$backup_file"
    else
        restore_sql "$backup_file"
    fi
    
    log "Data-only restore completed"
}

# Interactive backup selection
select_backup_interactive() {
    if [ ! -d "$BACKUP_DIR" ] || [ -z "$(ls -A $BACKUP_DIR 2>/dev/null)" ]; then
        error "No backups found in $BACKUP_DIR"
        exit 1
    fi
    
    echo "Available backup files:"
    echo
    
    local backup_files=()
    local counter=1
    
    # List all backup files
    for file in "$BACKUP_DIR"/*; do
        if [ -f "$file" ]; then
            echo "[$counter] $(basename "$file")"
            backup_files+=("$file")
            ((counter++))
        fi
    done
    
    echo
    read -p "Select backup file (number): " selection
    
    # Validate selection
    if ! [[ "$selection" =~ ^[0-9]+$ ]] || [ "$selection" -lt 1 ] || [ "$selection" -gt "${#backup_files[@]}" ]; then
        error "Invalid selection"
        exit 1
    fi
    
    echo "${backup_files[$((selection-1))]}"
}

# Verify restore
verify_restore() {
    log "Verifying restore..."
    
    # Check if database exists and has tables
    local table_count=$(psql -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -d "$DB_NAME" \
        -tAc "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema='public';")
    
    if [ "$table_count" -gt 0 ]; then
        log "Verification successful: $table_count tables found"
        
        # Show some basic stats
        echo
        echo "Database statistics after restore:"
        psql -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -d "$DB_NAME" -c "
            SELECT 
                schemaname,
                tablename,
                n_live_tup as row_count
            FROM pg_stat_user_tables 
            WHERE n_live_tup > 0
            ORDER BY n_live_tup DESC
            LIMIT 10;
        "
    else
        warning "Verification failed: No tables found in database"
    fi
}

# Show usage
show_usage() {
    echo "Usage: $0 [OPTIONS] [backup_file]"
    echo
    echo "Options:"
    echo "  --interactive    Select backup file interactively"
    echo "  --schema-only    Restore schema only"
    echo "  --data-only      Restore data only"
    echo "  --drop-first     Drop database before restore"
    echo "  --verify         Verify restore after completion"
    echo "  --list-backups   List available backup files"
    echo "  --help           Show this help message"
    echo
    echo "Examples:"
    echo "  $0 backup.sql                    # Restore from specific file"
    echo "  $0 --interactive                 # Choose backup interactively"
    echo "  $0 --drop-first backup.dump      # Drop database and restore"
    echo "  $0 --schema-only schema.sql      # Restore schema only"
    echo "  $0 --data-only --verify data.sql # Restore data and verify"
}

# List available backups
list_available_backups() {
    echo "Available backup files in $BACKUP_DIR:"
    echo
    
    if [ ! -d "$BACKUP_DIR" ] || [ -z "$(ls -A $BACKUP_DIR 2>/dev/null)" ]; then
        echo "No backup files found"
        return
    fi
    
    ls -lah "$BACKUP_DIR" | grep -v "^d" | awk '{print $9, $5, $6, $7, $8}' | column -t
}

# Main execution
main() {
    local backup_file=""
    local restore_mode="full"
    local drop_first=false
    local verify_after=false
    local interactive=false
    
    # Parse command line arguments
    while [[ $# -gt 0 ]]; do
        case $1 in
            --interactive)
                interactive=true
                shift
                ;;
            --schema-only)
                restore_mode="schema"
                shift
                ;;
            --data-only)
                restore_mode="data"
                shift
                ;;
            --drop-first)
                drop_first=true
                shift
                ;;
            --verify)
                verify_after=true
                shift
                ;;
            --list-backups)
                list_available_backups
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
                backup_file="$1"
                shift
                ;;
        esac
    done
    
    # Run pre-checks
    check_dependencies
    test_connection
    
    # Select backup file
    if [ "$interactive" = true ]; then
        backup_file=$(select_backup_interactive)
    elif [ -z "$backup_file" ]; then
        error "No backup file specified"
        show_usage
        exit 1
    fi
    
    # Check if backup file exists
    if [ ! -f "$backup_file" ]; then
        # Try looking in backup directory
        if [ -f "$BACKUP_DIR/$backup_file" ]; then
            backup_file="$BACKUP_DIR/$backup_file"
        else
            error "Backup file not found: $backup_file"
            exit 1
        fi
    fi
    
    # Show backup info
    info "Backup file selected:"
    get_backup_info "$backup_file"
    echo
    
    # Confirm restore
    warning "This will restore the database: $DB_NAME"
    if [ "$drop_first" = true ]; then
        warning "The database will be DROPPED first!"
    fi
    read -p "Are you sure you want to continue? (yes/no): " confirm
    
    if [ "$confirm" != "yes" ]; then
        log "Restore cancelled"
        exit 0
    fi
    
    # Drop database if requested
    if [ "$drop_first" = true ]; then
        drop_database
    fi
    
    # Perform restore based on mode
    case $restore_mode in
        schema)
            restore_schema_only "$backup_file"
            ;;
        data)
            restore_data_only "$backup_file"
            ;;
        *)
            if [[ "$backup_file" == *.dump ]]; then
                restore_custom "$backup_file"
            else
                restore_sql "$backup_file"
            fi
            ;;
    esac
    
    # Verify if requested
    if [ "$verify_after" = true ]; then
        verify_restore
    fi
    
    log "Database restore completed successfully!"
}

# Execute main function
main "$@"