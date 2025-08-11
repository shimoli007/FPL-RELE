#!/bin/bash

set -e

# Database seeding script for FPL Mobile App
# Usage: ./seed-database.sh [options]

# Configuration
DB_NAME=${DB_NAME:-"fpl_mobile_app"}
DB_USER=${DB_USER:-"fpl_user"}
DB_HOST=${DB_HOST:-"localhost"}
DB_PORT=${DB_PORT:-"5432"}
BACKEND_DIR="./backend"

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

# Check if database is accessible
check_database() {
    log "Checking database connection..."
    
    if ! command -v psql &> /dev/null; then
        error "psql not found. Please install PostgreSQL client tools."
        exit 1
    fi
    
    # Test connection
    if ! psql -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -d "$DB_NAME" -c '\q' 2>/dev/null; then
        error "Cannot connect to database. Please check your connection settings."
        error "Make sure the database exists and migrations have been run."
        exit 1
    fi
    
    log "Database connection successful"
}

# Check if migrations have been run
check_migrations() {
    log "Checking if database migrations have been run..."
    
    # Check if migrations table exists and has records
    local migration_count=$(psql -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -d "$DB_NAME" \
        -tAc "SELECT COUNT(*) FROM information_schema.tables WHERE table_name='migrations';" 2>/dev/null || echo "0")
    
    if [ "$migration_count" -eq 0 ]; then
        error "Migrations table not found. Please run migrations first:"
        error "  ./scripts/migrate.sh"
        exit 1
    fi
    
    local executed_migrations=$(psql -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -d "$DB_NAME" \
        -tAc "SELECT COUNT(*) FROM migrations;" 2>/dev/null || echo "0")
    
    if [ "$executed_migrations" -eq 0 ]; then
        error "No migrations have been executed. Please run migrations first:"
        error "  ./scripts/migrate.sh"
        exit 1
    fi
    
    log "Found $executed_migrations executed migrations"
}

# Check if seeds have already been run
check_existing_seeds() {
    # Check if seeds table exists
    local seeds_table_exists=$(psql -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -d "$DB_NAME" \
        -tAc "SELECT COUNT(*) FROM information_schema.tables WHERE table_name='seeds';" 2>/dev/null || echo "0")
    
    if [ "$seeds_table_exists" -eq 0 ]; then
        log "Seeds table doesn't exist, will be created during seeding"
        return
    fi
    
    # Check executed seeds
    local executed_seeds=$(psql -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -d "$DB_NAME" \
        -tAc "SELECT COUNT(*) FROM seeds;" 2>/dev/null || echo "0")
    
    if [ "$executed_seeds" -gt 0 ]; then
        warning "Found $executed_seeds already executed seeds"
        echo "Existing seeds:"
        psql -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -d "$DB_NAME" \
            -c "SELECT filename, executed_at FROM seeds ORDER BY executed_at;"
        echo
    fi
}

# Run database seeds using Node.js connection module
run_seeds_nodejs() {
    log "Running database seeds using Node.js..."
    
    if [ ! -f "$BACKEND_DIR/src/database/connection.js" ]; then
        error "Database connection module not found: $BACKEND_DIR/src/database/connection.js"
        exit 1
    fi
    
    # Change to backend directory
    cd "$BACKEND_DIR"
    
    # Create a temporary seed runner script
    cat > temp_seed_runner.js << 'EOF'
const { runSeeds } = require('./src/database/connection');

async function main() {
    try {
        console.log('Starting database seeding...');
        await runSeeds();
        console.log('Database seeding completed successfully!');
        process.exit(0);
    } catch (error) {
        console.error('Database seeding failed:', error);
        process.exit(1);
    }
}

main();
EOF
    
    # Run the seeding
    if node temp_seed_runner.js; then
        log "Seeds executed successfully via Node.js"
    else
        error "Failed to execute seeds via Node.js"
        rm -f temp_seed_runner.js
        exit 1
    fi
    
    # Clean up
    rm -f temp_seed_runner.js
    cd - > /dev/null
}

# Run seeds directly with psql
run_seeds_direct() {
    local seeds_dir="$BACKEND_DIR/src/database/seeds"
    
    log "Running database seeds directly with psql..."
    
    if [ ! -d "$seeds_dir" ]; then
        error "Seeds directory not found: $seeds_dir"
        exit 1
    fi
    
    # Create seeds tracking table if it doesn't exist
    psql -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -d "$DB_NAME" -c "
        CREATE TABLE IF NOT EXISTS seeds (
            id SERIAL PRIMARY KEY,
            filename VARCHAR(255) NOT NULL UNIQUE,
            executed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );
    " > /dev/null
    
    # Get list of executed seeds
    local executed_seeds=$(psql -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -d "$DB_NAME" \
        -tAc "SELECT filename FROM seeds;")
    
    # Find and execute seed files
    local seed_files=()
    while IFS= read -r -d '' file; do
        seed_files+=("$file")
    done < <(find "$seeds_dir" -name "*.sql" -print0 | sort -z)
    
    if [ ${#seed_files[@]} -eq 0 ]; then
        warning "No seed files found in $seeds_dir"
        return
    fi
    
    log "Found ${#seed_files[@]} seed files"
    
    # Execute each seed file
    for seed_file in "${seed_files[@]}"; do
        local filename=$(basename "$seed_file")
        
        # Check if already executed
        if echo "$executed_seeds" | grep -q "$filename"; then
            info "Skipping already executed seed: $filename"
            continue
        fi
        
        log "Executing seed: $filename"
        
        # Execute seed file in a transaction
        psql -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -d "$DB_NAME" << EOF
BEGIN;
\i $seed_file
INSERT INTO seeds (filename) VALUES ('$filename');
COMMIT;
EOF
        
        if [ $? -eq 0 ]; then
            log "Seed $filename executed successfully"
        else
            error "Failed to execute seed: $filename"
            exit 1
        fi
    done
}

# Reset seeds (re-run all)
reset_seeds() {
    warning "This will reset all seeds and re-run them"
    read -p "Are you sure you want to continue? (yes/no): " confirm
    
    if [ "$confirm" != "yes" ]; then
        log "Reset cancelled"
        return
    fi
    
    log "Resetting seeds..."
    
    # Drop and recreate seeds table
    psql -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -d "$DB_NAME" -c "
        DROP TABLE IF EXISTS seeds;
        CREATE TABLE seeds (
            id SERIAL PRIMARY KEY,
            filename VARCHAR(255) NOT NULL UNIQUE,
            executed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );
    " > /dev/null
    
    # Run seeds
    run_seeds_direct
    
    log "Seeds reset completed"
}

# Show database statistics after seeding
show_statistics() {
    log "Database statistics after seeding:"
    echo
    
    # Show table row counts
    psql -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -d "$DB_NAME" -c "
        SELECT 
            schemaname,
            tablename,
            n_live_tup as rows
        FROM pg_stat_user_tables 
        WHERE n_live_tup > 0
        ORDER BY n_live_tup DESC;
    "
    
    echo
    
    # Show achievements count
    local achievements_count=$(psql -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -d "$DB_NAME" \
        -tAc "SELECT COUNT(*) FROM achievements;" 2>/dev/null || echo "0")
    
    if [ "$achievements_count" -gt 0 ]; then
        log "Achievement categories:"
        psql -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -d "$DB_NAME" -c "
            SELECT category, COUNT(*) as count 
            FROM achievements 
            GROUP BY category 
            ORDER BY count DESC;
        "
        echo
    fi
    
    # Show sample league info
    local leagues_count=$(psql -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -d "$DB_NAME" \
        -tAc "SELECT COUNT(*) FROM league_systems;" 2>/dev/null || echo "0")
    
    if [ "$leagues_count" -gt 0 ]; then
        log "Sample leagues created:"
        psql -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -d "$DB_NAME" -c "
            SELECT name, status, current_participants, divisions_count 
            FROM league_systems;
        "
    fi
}

# List available seed files
list_seeds() {
    local seeds_dir="$BACKEND_DIR/src/database/seeds"
    
    echo "Available seed files in $seeds_dir:"
    echo
    
    if [ ! -d "$seeds_dir" ]; then
        echo "Seeds directory not found"
        return
    fi
    
    local seed_files
    mapfile -t seed_files < <(find "$seeds_dir" -name "*.sql" | sort)
    
    if [ ${#seed_files[@]} -eq 0 ]; then
        echo "No seed files found"
        return
    fi
    
    for file in "${seed_files[@]}"; do
        echo "  $(basename "$file")"
    done
    echo
    
    # Show executed seeds
    if psql -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -d "$DB_NAME" \
        -c "SELECT 1 FROM information_schema.tables WHERE table_name='seeds'" 2>/dev/null | grep -q 1; then
        
        echo "Executed seeds:"
        psql -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -d "$DB_NAME" -c "
            SELECT filename, executed_at 
            FROM seeds 
            ORDER BY executed_at;
        "
    else
        echo "No seeds have been executed yet"
    fi
}

# Show usage
show_usage() {
    echo "Usage: $0 [OPTIONS]"
    echo
    echo "Options:"
    echo "  --direct     Run seeds directly with psql (default)"
    echo "  --nodejs     Run seeds using Node.js connection module"
    echo "  --reset      Reset and re-run all seeds"
    echo "  --list       List available seed files"
    echo "  --stats      Show database statistics after seeding"
    echo "  --help       Show this help message"
    echo
    echo "Examples:"
    echo "  $0                    # Run seeds with default method"
    echo "  $0 --nodejs --stats   # Run with Node.js and show stats"
    echo "  $0 --reset            # Reset and re-run all seeds"
    echo "  $0 --list             # List seed files"
}

# Main execution
main() {
    local run_method="direct"
    local show_stats=false
    local reset_mode=false
    
    # Parse command line arguments
    while [[ $# -gt 0 ]]; do
        case $1 in
            --direct)
                run_method="direct"
                shift
                ;;
            --nodejs)
                run_method="nodejs"
                shift
                ;;
            --reset)
                reset_mode=true
                shift
                ;;
            --stats)
                show_stats=true
                shift
                ;;
            --list)
                list_seeds
                exit 0
                ;;
            --help)
                show_usage
                exit 0
                ;;
            *)
                error "Unknown option: $1"
                show_usage
                exit 1
                ;;
        esac
    done
    
    # Run pre-checks
    check_database
    check_migrations
    
    # Show existing seeds
    check_existing_seeds
    
    # Execute based on mode
    if [ "$reset_mode" = true ]; then
        reset_seeds
    else
        case $run_method in
            nodejs)
                run_seeds_nodejs
                ;;
            *)
                run_seeds_direct
                ;;
        esac
    fi
    
    # Show statistics if requested
    if [ "$show_stats" = true ]; then
        echo
        show_statistics
    fi
    
    log "Database seeding process completed!"
}

# Execute main function
main "$@"