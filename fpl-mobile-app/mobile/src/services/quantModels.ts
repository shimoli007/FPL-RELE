/**
 * Advanced Quantitative Models for FPL Analytics
 * Implements best practices from financial quantitative analysis
 * for player performance prediction and portfolio optimization
 */

interface PlayerMetrics {
  id: number;
  webName: string;
  position: string;
  price: number;
  points: number;
  form: number;
  minutes: number;
  goals: number;
  assists: number;
  cleanSheets: number;
  saves: number;
  selectedBy: number;
  transfersIn: number;
  transfersOut: number;
  influence: number;
  creativity: number;
  threat: number;
  ictIndex: number;
  expectedGoals: number;
  expectedAssists: number;
  expectedGoalInvolvements: number;
}

interface FixtureDifficulty {
  gameweek: number;
  opponent: string;
  isHome: boolean;
  difficulty: number;
  strength: number;
}

interface ModelOutput {
  expectedPoints: number;
  confidence: number;
  variance: number;
  sharpeRatio: number;
  beta: number;
  alpha: number;
  valueAtRisk: number;
  expectedShortfall: number;
}

/**
 * Monte Carlo Simulation Engine
 * Generates probability distributions for player performance
 */
class MonteCarloEngine {
  private readonly SIMULATIONS = 10000;
  private readonly TIME_HORIZON = 5; // gameweeks

  /**
   * Runs Monte Carlo simulation for player expected points
   * Uses geometric Brownian motion with mean reversion
   */
  simulatePlayerPerformance(
    player: PlayerMetrics,
    fixtures: FixtureDifficulty[],
    marketData: { volatility: number; meanReversion: number }
  ): ModelOutput {
    const simulations: number[] = [];
    const { volatility, meanReversion } = marketData;
    
    // Base expected points from fundamental analysis
    const baseExpected = this.calculateFundamentalValue(player, fixtures);
    
    for (let i = 0; i < this.SIMULATIONS; i++) {
      let currentPoints = baseExpected;
      
      for (let week = 0; week < this.TIME_HORIZON; week++) {
        // Generate correlated random shocks
        const shock = this.generateCorrelatedShock(player.position, volatility);
        
        // Apply mean reversion
        const meanReversionFactor = Math.exp(-meanReversion * week);
        
        // Geometric Brownian Motion with mean reversion
        currentPoints *= Math.exp(
          (baseExpected * meanReversionFactor - 0.5 * volatility * volatility) +
          volatility * shock
        );
      }
      
      simulations.push(Math.max(0, currentPoints)); // Points can't be negative
    }
    
    return this.calculateRiskMetrics(simulations, baseExpected);
  }

  private calculateFundamentalValue(
    player: PlayerMetrics,
    fixtures: FixtureDifficulty[]
  ): number {
    // Weighted combination of multiple predictive factors
    const formWeight = 0.25;
    const xPointsWeight = 0.35;
    const fixtureWeight = 0.20;
    const minutesWeight = 0.10;
    const momentumWeight = 0.10;
    
    const formScore = Math.min(player.form / 10, 1);
    const xPointsScore = (player.expectedGoalInvolvements * 6) + (player.minutes / 90 * 2);
    const fixtureScore = this.calculateFixtureScore(fixtures);
    const minutesScore = Math.min(player.minutes / 2700, 1); // Normalize to 90min * 30 games
    const momentumScore = this.calculateMomentum(player);
    
    return (
      formScore * formWeight +
      xPointsScore * xPointsWeight +
      fixtureScore * fixtureWeight +
      minutesScore * minutesWeight +
      momentumScore * momentumWeight
    ) * 10; // Scale to FPL points range
  }

  private generateCorrelatedShock(position: string, volatility: number): number {
    // Position-specific correlation matrix for realistic simulation
    const positionVolatility = {
      'GKP': volatility * 0.6,  // Goalkeepers less volatile
      'DEF': volatility * 0.8,  // Defenders moderate volatility
      'MID': volatility * 1.0,  // Midfielders base volatility
      'FWD': volatility * 1.2,  // Forwards more volatile
    };
    
    const adjustedVol = positionVolatility[position as keyof typeof positionVolatility] || volatility;
    
    // Box-Muller transformation for normal distribution
    const u1 = Math.random();
    const u2 = Math.random();
    return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2) * adjustedVol;
  }

  private calculateFixtureScore(fixtures: FixtureDifficulty[]): number {
    if (fixtures.length === 0) return 0.5;
    
    const weightedDifficulty = fixtures.reduce((sum, fixture, index) => {
      const weight = Math.pow(0.9, index); // Exponential decay for future fixtures
      const homeAdvantage = fixture.isHome ? 0.1 : -0.1;
      const adjustedDifficulty = (6 - fixture.difficulty) / 5 + homeAdvantage;
      return sum + adjustedDifficulty * weight;
    }, 0);
    
    return Math.min(Math.max(weightedDifficulty / fixtures.length, 0), 1);
  }

  private calculateMomentum(player: PlayerMetrics): number {
    // Price momentum and ownership momentum as market sentiment indicators
    const priceMomentum = player.transfersIn > player.transfersOut ? 0.1 : -0.1;
    const ownershipEffect = Math.log(player.selectedBy / 100 + 1) * 0.05;
    
    return Math.min(Math.max(priceMomentum + ownershipEffect, -0.2), 0.2);
  }

  private calculateRiskMetrics(simulations: number[], baseExpected: number): ModelOutput {
    simulations.sort((a, b) => a - b);
    
    const mean = simulations.reduce((sum, val) => sum + val, 0) / simulations.length;
    const variance = simulations.reduce((sum, val) => sum + Math.pow(val - mean, 2), 0) / simulations.length;
    const stdDev = Math.sqrt(variance);
    
    // Value at Risk (95% confidence)
    const varIndex = Math.floor(this.SIMULATIONS * 0.05);
    const valueAtRisk = baseExpected - simulations[varIndex];
    
    // Expected Shortfall (conditional VaR)
    const expectedShortfall = baseExpected - 
      simulations.slice(0, varIndex).reduce((sum, val) => sum + val, 0) / varIndex;
    
    // Sharpe Ratio (risk-adjusted return)
    const riskFreeRate = 4.0; // Baseline expected points
    const sharpeRatio = stdDev > 0 ? (mean - riskFreeRate) / stdDev : 0;
    
    // Beta (systematic risk relative to market)
    const marketReturn = 6.0; // Average player expected points
    const beta = variance > 0 ? (mean - riskFreeRate) / (marketReturn - riskFreeRate) : 1;
    
    // Alpha (excess return)
    const alpha = mean - (riskFreeRate + beta * (marketReturn - riskFreeRate));
    
    // Confidence based on data quality and model fit
    const confidence = Math.min(Math.max(
      1 - (stdDev / mean) - (Math.abs(mean - baseExpected) / baseExpected),
      0.1
    ), 0.95);
    
    return {
      expectedPoints: mean,
      confidence,
      variance,
      sharpeRatio,
      beta,
      alpha,
      valueAtRisk,
      expectedShortfall,
    };
  }
}

/**
 * Portfolio Optimization Engine
 * Implements Modern Portfolio Theory for FPL team selection
 */
class PortfolioOptimizer {
  private readonly BUDGET_CONSTRAINT = 100.0;
  private readonly POSITION_CONSTRAINTS = {
    'GKP': { min: 2, max: 2 },
    'DEF': { min: 5, max: 5 },
    'MID': { min: 5, max: 5 },
    'FWD': { min: 3, max: 3 },
  };

  /**
   * Optimizes team selection using mean-variance optimization
   * Subject to budget and position constraints
   */
  optimizeTeam(
    players: PlayerMetrics[],
    expectedReturns: number[],
    covarianceMatrix: number[][],
    riskAversion: number = 1.0
  ): {
    selectedPlayers: PlayerMetrics[];
    expectedReturn: number;
    expectedRisk: number;
    sharpeRatio: number;
    weights: number[];
  } {
    // Genetic Algorithm for constrained optimization
    const populationSize = 100;
    const generations = 500;
    const mutationRate = 0.1;
    const crossoverRate = 0.8;
    
    let population = this.initializePopulation(players, populationSize);
    
    for (let gen = 0; gen < generations; gen++) {
      // Evaluate fitness
      const fitness = population.map(individual => 
        this.calculateFitness(individual, players, expectedReturns, covarianceMatrix, riskAversion)
      );
      
      // Selection, crossover, and mutation
      population = this.evolvePopulation(population, fitness, crossoverRate, mutationRate);
      
      // Early stopping if converged
      if (gen % 50 === 0) {
        const bestFitness = Math.max(...fitness);
        const avgFitness = fitness.reduce((sum, f) => sum + f, 0) / fitness.length;
        if (bestFitness - avgFitness < 0.001) break;
      }
    }
    
    // Return best solution
    const finalFitness = population.map(individual => 
      this.calculateFitness(individual, players, expectedReturns, covarianceMatrix, riskAversion)
    );
    
    const bestIndex = finalFitness.indexOf(Math.max(...finalFitness));
    const bestTeam = population[bestIndex];
    
    return this.formatOptimizationResult(bestTeam, players, expectedReturns, covarianceMatrix);
  }

  private initializePopulation(players: PlayerMetrics[], size: number): boolean[][] {
    const population: boolean[][] = [];
    
    for (let i = 0; i < size; i++) {
      let individual: boolean[];
      let attempts = 0;
      
      do {
        individual = this.generateRandomTeam(players);
        attempts++;
      } while (!this.isValidTeam(individual, players) && attempts < 100);
      
      population.push(individual);
    }
    
    return population;
  }

  private generateRandomTeam(players: PlayerMetrics[]): boolean[] {
    const team = new Array(players.length).fill(false);
    const positionCounts = { 'GKP': 0, 'DEF': 0, 'MID': 0, 'FWD': 0 };
    let totalCost = 0;
    
    // Randomly select players within constraints
    const shuffledIndices = Array.from({ length: players.length }, (_, i) => i)
      .sort(() => Math.random() - 0.5);
    
    for (const index of shuffledIndices) {
      const player = players[index];
      const position = player.position as keyof typeof positionCounts;
      
      if (
        positionCounts[position] < this.POSITION_CONSTRAINTS[position].max &&
        totalCost + player.price <= this.BUDGET_CONSTRAINT
      ) {
        team[index] = true;
        positionCounts[position]++;
        totalCost += player.price;
        
        if (Object.values(positionCounts).reduce((sum, count) => sum + count, 0) === 15) {
          break;
        }
      }
    }
    
    return team;
  }

  private isValidTeam(team: boolean[], players: PlayerMetrics[]): boolean {
    const positionCounts = { 'GKP': 0, 'DEF': 0, 'MID': 0, 'FWD': 0 };
    let totalCost = 0;
    
    for (let i = 0; i < team.length; i++) {
      if (team[i]) {
        const player = players[i];
        const position = player.position as keyof typeof positionCounts;
        positionCounts[position]++;
        totalCost += player.price;
      }
    }
    
    // Check constraints
    for (const [position, constraint] of Object.entries(this.POSITION_CONSTRAINTS)) {
      const count = positionCounts[position as keyof typeof positionCounts];
      if (count < constraint.min || count > constraint.max) {
        return false;
      }
    }
    
    return totalCost <= this.BUDGET_CONSTRAINT;
  }

  private calculateFitness(
    team: boolean[],
    players: PlayerMetrics[],
    expectedReturns: number[],
    covarianceMatrix: number[][],
    riskAversion: number
  ): number {
    if (!this.isValidTeam(team, players)) return -Infinity;
    
    const selectedIndices = team.map((selected, index) => selected ? index : -1)
      .filter(index => index !== -1);
    
    // Calculate expected return
    const expectedReturn = selectedIndices.reduce((sum, index) => sum + expectedReturns[index], 0);
    
    // Calculate portfolio variance
    let portfolioVariance = 0;
    for (const i of selectedIndices) {
      for (const j of selectedIndices) {
        portfolioVariance += covarianceMatrix[i][j];
      }
    }
    
    // Utility function: return - risk_aversion * variance
    return expectedReturn - riskAversion * portfolioVariance;
  }

  private evolvePopulation(
    population: boolean[][],
    fitness: number[],
    crossoverRate: number,
    mutationRate: number
  ): boolean[][] {
    const newPopulation: boolean[][] = [];
    
    // Elitism: keep best 10%
    const sortedIndices = fitness.map((_, index) => index)
      .sort((a, b) => fitness[b] - fitness[a]);
    
    const eliteCount = Math.floor(population.length * 0.1);
    for (let i = 0; i < eliteCount; i++) {
      newPopulation.push([...population[sortedIndices[i]]]);
    }
    
    // Generate offspring
    while (newPopulation.length < population.length) {
      const parent1 = this.tournamentSelection(population, fitness);
      const parent2 = this.tournamentSelection(population, fitness);
      
      let offspring1 = [...parent1];
      let offspring2 = [...parent2];
      
      if (Math.random() < crossoverRate) {
        [offspring1, offspring2] = this.crossover(parent1, parent2);
      }
      
      if (Math.random() < mutationRate) {
        offspring1 = this.mutate(offspring1);
      }
      
      if (Math.random() < mutationRate) {
        offspring2 = this.mutate(offspring2);
      }
      
      newPopulation.push(offspring1);
      if (newPopulation.length < population.length) {
        newPopulation.push(offspring2);
      }
    }
    
    return newPopulation;
  }

  private tournamentSelection(population: boolean[][], fitness: number[]): boolean[] {
    const tournamentSize = 3;
    const tournament = Array.from({ length: tournamentSize }, () => 
      Math.floor(Math.random() * population.length)
    );
    
    const winner = tournament.reduce((best, current) => 
      fitness[current] > fitness[best] ? current : best
    );
    
    return population[winner];
  }

  private crossover(parent1: boolean[], parent2: boolean[]): [boolean[], boolean[]] {
    const crossoverPoint = Math.floor(Math.random() * parent1.length);
    
    const offspring1 = [
      ...parent1.slice(0, crossoverPoint),
      ...parent2.slice(crossoverPoint)
    ];
    
    const offspring2 = [
      ...parent2.slice(0, crossoverPoint),
      ...parent1.slice(crossoverPoint)
    ];
    
    return [offspring1, offspring2];
  }

  private mutate(individual: boolean[]): boolean[] {
    const mutated = [...individual];
    const mutationPoints = Math.floor(Math.random() * 3) + 1; // 1-3 mutations
    
    for (let i = 0; i < mutationPoints; i++) {
      const index = Math.floor(Math.random() * mutated.length);
      mutated[index] = !mutated[index];
    }
    
    return mutated;
  }

  private formatOptimizationResult(
    team: boolean[],
    players: PlayerMetrics[],
    expectedReturns: number[],
    covarianceMatrix: number[][]
  ): {
    selectedPlayers: PlayerMetrics[];
    expectedReturn: number;
    expectedRisk: number;
    sharpeRatio: number;
    weights: number[];
  } {
    const selectedPlayers = players.filter((_, index) => team[index]);
    const selectedIndices = team.map((selected, index) => selected ? index : -1)
      .filter(index => index !== -1);
    
    const expectedReturn = selectedIndices.reduce((sum, index) => sum + expectedReturns[index], 0);
    
    let expectedRisk = 0;
    for (const i of selectedIndices) {
      for (const j of selectedIndices) {
        expectedRisk += covarianceMatrix[i][j];
      }
    }
    expectedRisk = Math.sqrt(expectedRisk);
    
    const riskFreeRate = 60; // 15 players * 4 points baseline
    const sharpeRatio = expectedRisk > 0 ? (expectedReturn - riskFreeRate) / expectedRisk : 0;
    
    const weights = team.map(selected => selected ? 1 / selectedPlayers.length : 0);
    
    return {
      selectedPlayers,
      expectedReturn,
      expectedRisk,
      sharpeRatio,
      weights,
    };
  }
}

/**
 * Real-time Data Processing Engine
 * Implements high-frequency data processing for live updates
 */
class RealTimeProcessor {
  private updateQueue: Array<{ type: string; data: any; timestamp: number }> = [];
  private processingInterval: NodeJS.Timeout | null = null;
  private readonly BATCH_SIZE = 50;
  private readonly PROCESSING_INTERVAL = 100; // ms

  startProcessing(callback: (updates: any[]) => void): void {
    this.processingInterval = setInterval(() => {
      if (this.updateQueue.length === 0) return;
      
      const batch = this.updateQueue.splice(0, this.BATCH_SIZE);
      const processedUpdates = this.processBatch(batch);
      
      if (processedUpdates.length > 0) {
        callback(processedUpdates);
      }
    }, this.PROCESSING_INTERVAL);
  }

  stopProcessing(): void {
    if (this.processingInterval) {
      clearInterval(this.processingInterval);
      this.processingInterval = null;
    }
  }

  addUpdate(type: string, data: any): void {
    this.updateQueue.push({
      type,
      data,
      timestamp: Date.now(),
    });
    
    // Prevent memory leaks from excessive queuing
    if (this.updateQueue.length > 1000) {
      this.updateQueue = this.updateQueue.slice(-500); // Keep most recent 500
    }
  }

  private processBatch(batch: Array<{ type: string; data: any; timestamp: number }>): any[] {
    // Group updates by type and player for efficient processing
    const groupedUpdates = new Map<string, any[]>();
    
    for (const update of batch) {
      const key = `${update.type}_${update.data.playerId || 'global'}`;
      if (!groupedUpdates.has(key)) {
        groupedUpdates.set(key, []);
      }
      groupedUpdates.get(key)!.push(update);
    }
    
    const processedUpdates: any[] = [];
    
    for (const [key, updates] of groupedUpdates) {
      const [type] = key.split('_');
      
      switch (type) {
        case 'price_change':
          processedUpdates.push(this.processPriceChanges(updates));
          break;
        case 'points_update':
          processedUpdates.push(this.processPointsUpdates(updates));
          break;
        case 'ownership_change':
          processedUpdates.push(this.processOwnershipChanges(updates));
          break;
        case 'fixture_update':
          processedUpdates.push(this.processFixtureUpdates(updates));
          break;
      }
    }
    
    return processedUpdates.filter(update => update !== null);
  }

  private processPriceChanges(updates: any[]): any {
    // Take the most recent price change for each player
    const latest = updates[updates.length - 1];
    return {
      type: 'price_change',
      playerId: latest.data.playerId,
      oldPrice: latest.data.oldPrice,
      newPrice: latest.data.newPrice,
      timestamp: latest.timestamp,
    };
  }

  private processPointsUpdates(updates: any[]): any {
    // Aggregate points updates
    const latest = updates[updates.length - 1];
    return {
      type: 'points_update',
      playerId: latest.data.playerId,
      points: latest.data.points,
      timestamp: latest.timestamp,
    };
  }

  private processOwnershipChanges(updates: any[]): any {
    const latest = updates[updates.length - 1];
    return {
      type: 'ownership_change',
      playerId: latest.data.playerId,
      ownership: latest.data.ownership,
      timestamp: latest.timestamp,
    };
  }

  private processFixtureUpdates(updates: any[]): any {
    const latest = updates[updates.length - 1];
    return {
      type: 'fixture_update',
      data: latest.data,
      timestamp: latest.timestamp,
    };
  }
}

// Export singleton instances for app-wide use
export const monteCarloEngine = new MonteCarloEngine();
export const portfolioOptimizer = new PortfolioOptimizer();
export const realTimeProcessor = new RealTimeProcessor();

// Utility functions for common calculations
export const calculatePlayerEfficiency = (player: PlayerMetrics): number => {
  return player.points / player.price;
};

export const calculateRiskAdjustedReturn = (
  expectedReturn: number,
  variance: number,
  riskFreeRate: number = 4
): number => {
  const stdDev = Math.sqrt(variance);
  return stdDev > 0 ? (expectedReturn - riskFreeRate) / stdDev : 0;
};

export const calculateBeta = (
  playerReturns: number[],
  marketReturns: number[]
): number => {
  if (playerReturns.length !== marketReturns.length) return 1;
  
  const playerMean = playerReturns.reduce((sum, ret) => sum + ret, 0) / playerReturns.length;
  const marketMean = marketReturns.reduce((sum, ret) => sum + ret, 0) / marketReturns.length;
  
  let covariance = 0;
  let marketVariance = 0;
  
  for (let i = 0; i < playerReturns.length; i++) {
    const playerDiff = playerReturns[i] - playerMean;
    const marketDiff = marketReturns[i] - marketMean;
    covariance += playerDiff * marketDiff;
    marketVariance += marketDiff * marketDiff;
  }
  
  return marketVariance > 0 ? covariance / marketVariance : 1;
};

export type { PlayerMetrics, FixtureDifficulty, ModelOutput };