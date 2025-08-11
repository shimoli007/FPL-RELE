import React, { useState, useEffect } from 'react';
import {
  View,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  RefreshControl,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { Card, Text, Button, Input, LoadingSpinner } from '@/components/base';
import { useTheme } from '@/hooks/useTheme';
import { useAppSelector } from '@/store/hooks';
import { selectUser } from '@/store/slices/fplSlice';

interface AvailableLeague {
  id: number;
  name: string;
  description: string;
  adminName: string;
  totalDivisions: number;
  totalManagers: number;
  maxManagers: number;
  isPrivate: boolean;
  startGameweek: number;
  currentGameweek: number;
  seasonLength: number;
  promotionSpots: number;
  relegationSpots: number;
  playoffSpots: number;
  autoPromotion: boolean;
  allowMidSeasonJoins: boolean;
  divisions: {
    id: number;
    name: string;
    level: number;
    currentManagers: number;
    maxManagers: number;
    canJoin: boolean;
    waitingList?: number;
  }[];
  createdAt: string;
  lastActivity: string;
}

interface LeagueJoinerProps {
  onLeagueJoin?: (leagueId: number, divisionId?: number) => void;
  onCancel?: () => void;
  style?: any;
}

const LeagueJoiner: React.FC<LeagueJoinerProps> = ({
  onLeagueJoin,
  onCancel,
  style,
}) => {
  const { theme } = useTheme();
  const user = useAppSelector(selectUser);
  
  const [leagues, setLeagues] = useState<AvailableLeague[]>([]);
  const [filteredLeagues, setFilteredLeagues] = useState<AvailableLeague[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [joining, setJoining] = useState<number | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [selectedLeague, setSelectedLeague] = useState<AvailableLeague | null>(null);
  const [password, setPassword] = useState('');
  const [showJoinCode, setShowJoinCode] = useState(false);

  useEffect(() => {
    loadAvailableLeagues();
  }, []);

  useEffect(() => {
    filterLeagues();
  }, [searchQuery, leagues]);

  const loadAvailableLeagues = async () => {
    setLoading(true);
    
    try {
      // Mock data for development
      const mockLeagues: AvailableLeague[] = [
        {
          id: 1,
          name: 'Premier FPL Championship',
          description: 'Competitive league with 4 divisions. Join the best FPL managers!',
          adminName: 'John Smith',
          totalDivisions: 4,
          totalManagers: 67,
          maxManagers: 80,
          isPrivate: false,
          startGameweek: 1,
          currentGameweek: 22,
          seasonLength: 38,
          promotionSpots: 3,
          relegationSpots: 3,
          playoffSpots: 4,
          autoPromotion: true,
          allowMidSeasonJoins: true,
          divisions: [
            { id: 1, name: 'Division 1', level: 1, currentManagers: 20, maxManagers: 20, canJoin: false, waitingList: 3 },
            { id: 2, name: 'Division 2', level: 2, currentManagers: 20, maxManagers: 20, canJoin: false, waitingList: 2 },
            { id: 3, name: 'Division 3', level: 3, currentManagers: 17, maxManagers: 20, canJoin: true },
            { id: 4, name: 'Division 4', level: 4, currentManagers: 10, maxManagers: 20, canJoin: true },
          ],
          createdAt: '2023-08-15T00:00:00Z',
          lastActivity: '2024-01-20T10:30:00Z',
        },
        {
          id: 2,
          name: 'Elite FPL League',
          description: 'High-stakes competition for serious FPL players',
          adminName: 'Sarah Johnson',
          totalDivisions: 2,
          totalManagers: 35,
          maxManagers: 40,
          isPrivate: true,
          startGameweek: 1,
          currentGameweek: 22,
          seasonLength: 38,
          promotionSpots: 2,
          relegationSpots: 2,
          playoffSpots: 2,
          autoPromotion: true,
          allowMidSeasonJoins: false,
          divisions: [
            { id: 5, name: 'Elite Division', level: 1, currentManagers: 20, maxManagers: 20, canJoin: false, waitingList: 1 },
            { id: 6, name: 'Championship Division', level: 2, currentManagers: 15, maxManagers: 20, canJoin: true },
          ],
          createdAt: '2023-08-20T00:00:00Z',
          lastActivity: '2024-01-20T14:15:00Z',
        },
        {
          id: 3,
          name: 'Casual FPL Fun',
          description: 'Relaxed league for casual players',
          adminName: 'Mike Wilson',
          totalDivisions: 1,
          totalManagers: 8,
          maxManagers: 20,
          isPrivate: false,
          startGameweek: 10,
          currentGameweek: 22,
          seasonLength: 38,
          promotionSpots: 1,
          relegationSpots: 1,
          playoffSpots: 2,
          autoPromotion: false,
          allowMidSeasonJoins: true,
          divisions: [
            { id: 7, name: 'Main Division', level: 1, currentManagers: 8, maxManagers: 20, canJoin: true },
          ],
          createdAt: '2023-10-05T00:00:00Z',
          lastActivity: '2024-01-19T16:45:00Z',
        },
      ];

      // Simulate API delay
      await new Promise(resolve => setTimeout(resolve, 1000));
      
      setLeagues(mockLeagues);
    } catch (error) {
      console.error('Failed to load leagues:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const filterLeagues = () => {
    let filtered = leagues;
    
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase();
      filtered = leagues.filter(
        league =>
          league.name.toLowerCase().includes(query) ||
          league.description.toLowerCase().includes(query) ||
          league.adminName.toLowerCase().includes(query)
      );
    }
    
    setFilteredLeagues(filtered);
  };

  const handleJoinLeague = async (league: AvailableLeague, divisionId?: number) => {
    if (league.isPrivate && !password) {
      setSelectedLeague(league);
      return;
    }
    
    if (!league.allowMidSeasonJoins && league.currentGameweek > league.startGameweek) {
      Alert.alert(
        'Cannot Join',
        'This league does not allow mid-season joins.',
        [{ text: 'OK' }]
      );
      return;
    }
    
    const availableDivision = divisionId 
      ? league.divisions.find(d => d.id === divisionId)
      : league.divisions.find(d => d.canJoin);
    
    if (!availableDivision?.canJoin) {
      Alert.alert(
        'Division Full',
        'All divisions are full. Would you like to join the waiting list?',
        [
          { text: 'Cancel' },
          { text: 'Join Waiting List', onPress: () => joinWaitingList(league) },
        ]
      );
      return;
    }
    
    setJoining(league.id);
    
    try {
      // Simulate API call
      await new Promise(resolve => setTimeout(resolve, 2000));
      
      Alert.alert(
        'Successfully Joined!',
        `You have joined ${league.name} in ${availableDivision.name}. Good luck!`,
        [
          {
            text: 'OK',
            onPress: () => onLeagueJoin?.(league.id, availableDivision.id),
          },
        ]
      );
    } catch (error) {
      Alert.alert('Error', 'Failed to join league. Please try again.');
    } finally {
      setJoining(null);
    }
  };

  const joinWaitingList = async (league: AvailableLeague) => {
    setJoining(league.id);
    
    try {
      // Simulate API call
      await new Promise(resolve => setTimeout(resolve, 1500));
      
      Alert.alert(
        'Added to Waiting List',
        `You have been added to the waiting list for ${league.name}. You'll be notified when a spot becomes available.`,
        [{ text: 'OK' }]
      );
    } catch (error) {
      Alert.alert('Error', 'Failed to join waiting list. Please try again.');
    } finally {
      setJoining(null);
    }
  };

  const handleJoinWithCode = async () => {
    if (!joinCode.trim()) {
      Alert.alert('Error', 'Please enter a league code.');
      return;
    }
    
    setJoining(-1);
    
    try {
      // Simulate API call
      await new Promise(resolve => setTimeout(resolve, 2000));
      
      Alert.alert(
        'League Found!',
        'Successfully found the league. Joining now...',
        [{ text: 'OK' }]
      );
    } catch (error) {
      Alert.alert('Error', 'League code not found or invalid.');
    } finally {
      setJoining(null);
    }
  };

  const handlePrivateLeagueJoin = async () => {
    if (!password.trim()) {
      Alert.alert('Error', 'Please enter the league password.');
      return;
    }
    
    if (selectedLeague) {
      await handleJoinLeague(selectedLeague);
      setSelectedLeague(null);
      setPassword('');
    }
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    const now = new Date();
    const diffInHours = Math.floor((now.getTime() - date.getTime()) / (1000 * 60 * 60));
    
    if (diffInHours < 24) {
      return `${diffInHours}h ago`;
    } else if (diffInHours < 168) {
      return `${Math.floor(diffInHours / 24)}d ago`;
    } else {
      return date.toLocaleDateString();
    }
  };

  const renderLeagueCard = (league: AvailableLeague) => {
    const availableSpots = league.maxManagers - league.totalManagers;
    const joinableDivisions = league.divisions.filter(d => d.canJoin);
    
    return (
      <Card key={league.id} style={styles.leagueCard}>
        <View style={styles.leagueHeader}>
          <View style={styles.leagueTitleRow}>
            <Text variant="h6" style={[styles.leagueName, { color: theme.colors.text }]}>
              {league.name}
            </Text>
            {league.isPrivate && (
              <Ionicons name="lock-closed" size={16} color={theme.colors.warning} />
            )}
          </View>
          <Text variant="caption" color="textSecondary">
            Created by {league.adminName} • {formatDate(league.lastActivity)}
          </Text>
        </View>
        
        <Text variant="body2" color="textSecondary" style={styles.leagueDescription}>
          {league.description}
        </Text>
        
        <View style={styles.leagueStats}>
          <View style={styles.statItem}>
            <Text variant="caption" color="textSecondary">Divisions</Text>
            <Text variant="body1" style={{ color: theme.colors.text }}>
              {league.totalDivisions}
            </Text>
          </View>
          <View style={styles.statItem}>
            <Text variant="caption" color="textSecondary">Managers</Text>
            <Text variant="body1" style={{ color: theme.colors.text }}>
              {league.totalManagers}/{league.maxManagers}
            </Text>
          </View>
          <View style={styles.statItem}>
            <Text variant="caption" color="textSecondary">Gameweek</Text>
            <Text variant="body1" style={{ color: theme.colors.text }}>
              {league.currentGameweek}
            </Text>
          </View>
          <View style={styles.statItem}>
            <Text variant="caption" color="textSecondary">P/R Spots</Text>
            <Text variant="body1" style={{ color: theme.colors.text }}>
              {league.promotionSpots}/{league.relegationSpots}
            </Text>
          </View>
        </View>
        
        <View style={styles.divisionsContainer}>
          <Text variant="body2" style={[styles.divisionsTitle, { color: theme.colors.text }]}>
            Available Divisions:
          </Text>
          {league.divisions.map(division => (
            <View key={division.id} style={styles.divisionRow}>
              <View style={styles.divisionInfo}>
                <Text variant="body2" style={{ color: theme.colors.text }}>
                  {division.name}
                </Text>
                <Text variant="caption" color="textSecondary">
                  {division.currentManagers}/{division.maxManagers} managers
                </Text>
              </View>
              
              {division.canJoin ? (
                <View style={[styles.statusBadge, { backgroundColor: theme.colors.success }]}>
                  <Text style={[styles.statusText, { color: theme.colors.background }]}>
                    Open
                  </Text>
                </View>
              ) : (
                <View style={styles.statusContainer}>
                  <View style={[styles.statusBadge, { backgroundColor: theme.colors.error }]}>
                    <Text style={[styles.statusText, { color: theme.colors.background }]}>
                      Full
                    </Text>
                  </View>
                  {division.waitingList && division.waitingList > 0 && (
                    <Text variant="caption" color="textSecondary" style={styles.waitingText}>
                      {division.waitingList} waiting
                    </Text>
                  )}
                </View>
              )}
            </View>
          ))}
        </View>
        
        <View style={styles.leagueFooter}>
          {!league.allowMidSeasonJoins && league.currentGameweek > league.startGameweek && (
            <Text variant="caption" style={{ color: theme.colors.error }}>
              ⚠ No mid-season joins allowed
            </Text>
          )}
          
          <Button
            title={joinableDivisions.length > 0 ? 'Join League' : 'Join Waiting List'}
            variant={joinableDivisions.length > 0 ? 'primary' : 'outline'}
            size="small"
            onPress={() => handleJoinLeague(league)}
            loading={joining === league.id}
            disabled={joining !== null}
            style={styles.joinButton}
          />
        </View>
      </Card>
    );
  };

  const renderPrivateLeagueModal = () => {
    if (!selectedLeague) return null;
    
    return (
      <View style={styles.overlay}>
        <Card style={styles.modal}>
          <View style={styles.modalHeader}>
            <Text variant="h6" style={{ color: theme.colors.text }}>
              Join Private League
            </Text>
            <TouchableOpacity
              onPress={() => {
                setSelectedLeague(null);
                setPassword('');
              }}
            >
              <Ionicons name="close" size={24} color={theme.colors.textSecondary} />
            </TouchableOpacity>
          </View>
          
          <Text variant="body1" style={[styles.modalText, { color: theme.colors.text }]}>
            {selectedLeague.name}
          </Text>
          <Text variant="body2" color="textSecondary" style={styles.modalDescription}>
            This is a private league. Please enter the password to join.
          </Text>
          
          <Input
            label="Password"
            value={password}
            onChangeText={setPassword}
            placeholder="Enter league password"
            secureTextEntry
            style={styles.passwordInput}
          />
          
          <View style={styles.modalButtons}>
            <Button
              title="Cancel"
              variant="outline"
              onPress={() => {
                setSelectedLeague(null);
                setPassword('');
              }}
              style={styles.modalButton}
            />
            <Button
              title="Join"
              onPress={handlePrivateLeagueJoin}
              loading={joining === selectedLeague.id}
              style={styles.modalButton}
            />
          </View>
        </Card>
      </View>
    );
  };

  if (loading) {
    return (
      <Card style={[styles.card, style]}>
        <View style={styles.header}>
          <Text variant="h6" style={{ color: theme.colors.text }}>
            Join League
          </Text>
        </View>
        <LoadingSpinner size="medium" style={styles.loading} />
      </Card>
    );
  }

  return (
    <>
      <Card style={[styles.card, style]}>
        <View style={styles.header}>
          <TouchableOpacity onPress={onCancel} style={styles.backButton}>
            <Ionicons name="arrow-back" size={24} color={theme.colors.textSecondary} />
          </TouchableOpacity>
          <Text variant="h6" style={{ color: theme.colors.text }}>
            Join P/R League
          </Text>
          <TouchableOpacity
            onPress={() => setShowJoinCode(!showJoinCode)}
            style={styles.codeButton}
          >
            <Ionicons
              name={showJoinCode ? 'search' : 'keypad'}
              size={20}
              color={theme.colors.primary}
            />
          </TouchableOpacity>
        </View>
        
        <View style={styles.searchContainer}>
          {showJoinCode ? (
            <View style={styles.joinCodeContainer}>
              <Input
                label="League Code"
                value={joinCode}
                onChangeText={setJoinCode}
                placeholder="Enter 6-digit league code"
                keyboardType="numeric"
                maxLength={6}
                style={styles.joinCodeInput}
              />
              <Button
                title="Join"
                onPress={handleJoinWithCode}
                loading={joining === -1}
                disabled={!joinCode.trim()}
                style={styles.joinCodeButton}
              />
            </View>
          ) : (
            <Input
              label="Search Leagues"
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder="Search by name, description, or admin"
              icon={<Ionicons name="search" size={20} color={theme.colors.textSecondary} />}
            />
          )}
        </View>
        
        <ScrollView
          style={styles.content}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                loadAvailableLeagues();
              }}
              tintColor={theme.colors.primary}
            />
          }
        >
          {filteredLeagues.length === 0 ? (
            <View style={styles.emptyState}>
              <Ionicons
                name="trophy-outline"
                size={48}
                color={theme.colors.textSecondary}
              />
              <Text variant="body1" color="textSecondary" style={styles.emptyText}>
                {searchQuery ? 'No leagues found matching your search' : 'No leagues available'}
              </Text>
            </View>
          ) : (
            filteredLeagues.map(renderLeagueCard)
          )}
        </ScrollView>
      </Card>
      
      {renderPrivateLeagueModal()}
    </>
  );
};

const styles = StyleSheet.create({
  card: {
    margin: 16,
    padding: 0,
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  backButton: {
    padding: 4,
  },
  codeButton: {
    padding: 4,
  },
  searchContainer: {
    padding: 16,
  },
  joinCodeContainer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 12,
  },
  joinCodeInput: {
    flex: 1,
  },
  joinCodeButton: {
    marginBottom: 6,
  },
  content: {
    flex: 1,
    paddingHorizontal: 16,
  },
  leagueCard: {
    marginBottom: 16,
    padding: 16,
  },
  leagueHeader: {
    marginBottom: 8,
  },
  leagueTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 4,
  },
  leagueName: {
    flex: 1,
  },
  leagueDescription: {
    marginBottom: 16,
    lineHeight: 18,
  },
  leagueStats: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 16,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: '#f0f0f0',
  },
  statItem: {
    alignItems: 'center',
  },
  divisionsContainer: {
    marginBottom: 16,
  },
  divisionsTitle: {
    marginBottom: 8,
    fontWeight: '600',
  },
  divisionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 6,
  },
  divisionInfo: {
    flex: 1,
  },
  statusContainer: {
    alignItems: 'flex-end',
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    minWidth: 50,
    alignItems: 'center',
  },
  statusText: {
    fontSize: 10,
    fontWeight: 'bold',
  },
  waitingText: {
    marginTop: 2,
  },
  leagueFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  joinButton: {
    minWidth: 100,
  },
  loading: {
    paddingVertical: 40,
  },
  emptyState: {
    alignItems: 'center',
    paddingVertical: 40,
  },
  emptyText: {
    marginTop: 12,
    textAlign: 'center',
  },
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 1000,
  },
  modal: {
    margin: 32,
    padding: 0,
    width: '80%',
    maxWidth: 400,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  modalText: {
    padding: 16,
    paddingBottom: 8,
    fontWeight: '600',
  },
  modalDescription: {
    paddingHorizontal: 16,
    paddingBottom: 16,
  },
  passwordInput: {
    marginHorizontal: 16,
    marginBottom: 16,
  },
  modalButtons: {
    flexDirection: 'row',
    padding: 16,
    gap: 12,
  },
  modalButton: {
    flex: 1,
  },
});

export default LeagueJoiner;