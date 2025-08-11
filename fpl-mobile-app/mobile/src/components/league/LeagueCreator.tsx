import React, { useState, useRef } from 'react';
import {
  View,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  Animated,
  Keyboard,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { Card, Text, Button, Input, LoadingSpinner } from '@/components/base';
import { useTheme } from '@/hooks/useTheme';
import { useAppSelector } from '@/store/hooks';
import { selectUser } from '@/store/slices/fplSlice';

interface LeagueSettings {
  name: string;
  description: string;
  maxManagers: number;
  divisionsCount: number;
  promotionSpots: number;
  relegationSpots: number;
  playoffSpots: number;
  isPrivate: boolean;
  password?: string;
  seasonLength: number;
  startGameweek: number;
  autoPromotion: boolean;
  allowMidSeasonJoins: boolean;
}

interface LeagueCreatorProps {
  onLeagueCreate?: (league: LeagueSettings) => void;
  onCancel?: () => void;
  style?: any;
}

const LeagueCreator: React.FC<LeagueCreatorProps> = ({
  onLeagueCreate,
  onCancel,
  style,
}) => {
  const { theme } = useTheme();
  const user = useAppSelector(selectUser);
  
  const [settings, setSettings] = useState<LeagueSettings>({
    name: '',
    description: '',
    maxManagers: 20,
    divisionsCount: 1,
    promotionSpots: 3,
    relegationSpots: 3,
    playoffSpots: 4,
    isPrivate: false,
    password: '',
    seasonLength: 38,
    startGameweek: 1,
    autoPromotion: true,
    allowMidSeasonJoins: true,
  });
  
  const [creating, setCreating] = useState(false);
  const [currentStep, setCurrentStep] = useState(1);
  const [errors, setErrors] = useState<Partial<Record<keyof LeagueSettings, string>>>({});
  
  const slideAnimation = useRef(new Animated.Value(0)).current;
  const fadeAnimation = useRef(new Animated.Value(1)).current;

  const validateStep = (step: number): boolean => {
    const newErrors: Partial<Record<keyof LeagueSettings, string>> = {};
    
    switch (step) {
      case 1:
        if (!settings.name.trim()) {
          newErrors.name = 'League name is required';
        } else if (settings.name.length < 3) {
          newErrors.name = 'League name must be at least 3 characters';
        } else if (settings.name.length > 50) {
          newErrors.name = 'League name must be less than 50 characters';
        }
        
        if (settings.description.length > 200) {
          newErrors.description = 'Description must be less than 200 characters';
        }
        break;
        
      case 2:
        if (settings.maxManagers < 4) {
          newErrors.maxManagers = 'Minimum 4 managers required';
        } else if (settings.maxManagers > 100) {
          newErrors.maxManagers = 'Maximum 100 managers allowed';
        }
        
        if (settings.divisionsCount < 1) {
          newErrors.divisionsCount = 'At least 1 division required';
        } else if (settings.divisionsCount > 5) {
          newErrors.divisionsCount = 'Maximum 5 divisions allowed';
        }
        
        const minManagersPerDivision = settings.promotionSpots + settings.relegationSpots + settings.playoffSpots + 1;
        if (settings.maxManagers / settings.divisionsCount < minManagersPerDivision) {
          newErrors.maxManagers = `Not enough managers for division structure. Need at least ${minManagersPerDivision * settings.divisionsCount} managers.`;
        }
        break;
        
      case 3:
        if (settings.promotionSpots < 1) {
          newErrors.promotionSpots = 'At least 1 promotion spot required';
        }
        
        if (settings.relegationSpots < 1) {
          newErrors.relegationSpots = 'At least 1 relegation spot required';
        }
        
        if (settings.playoffSpots < 0) {
          newErrors.playoffSpots = 'Playoff spots cannot be negative';
        }
        
        const totalSpots = settings.promotionSpots + settings.relegationSpots + settings.playoffSpots;
        const managersPerDivision = Math.floor(settings.maxManagers / settings.divisionsCount);
        if (totalSpots >= managersPerDivision) {
          newErrors.promotionSpots = 'Too many promotion/relegation/playoff spots for division size';
        }
        break;
        
      case 4:
        if (settings.isPrivate && !settings.password?.trim()) {
          newErrors.password = 'Password is required for private leagues';
        } else if (settings.password && settings.password.length < 4) {
          newErrors.password = 'Password must be at least 4 characters';
        }
        
        if (settings.startGameweek < 1 || settings.startGameweek > 38) {
          newErrors.startGameweek = 'Start gameweek must be between 1 and 38';
        }
        break;
    }
    
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const animateStep = (direction: 'next' | 'prev') => {
    const toValue = direction === 'next' ? -50 : 50;
    
    Animated.parallel([
      Animated.timing(fadeAnimation, {
        toValue: 0,
        duration: 200,
        useNativeDriver: true,
      }),
      Animated.timing(slideAnimation, {
        toValue: toValue,
        duration: 200,
        useNativeDriver: true,
      }),
    ]).start(() => {
      slideAnimation.setValue(-toValue);
      
      Animated.parallel([
        Animated.timing(fadeAnimation, {
          toValue: 1,
          duration: 200,
          useNativeDriver: true,
        }),
        Animated.timing(slideAnimation, {
          toValue: 0,
          duration: 200,
          useNativeDriver: true,
        }),
      ]).start();
    });
  };

  const nextStep = () => {
    Keyboard.dismiss();
    
    if (validateStep(currentStep)) {
      if (currentStep < 4) {
        animateStep('next');
        setCurrentStep(currentStep + 1);
      } else {
        handleCreateLeague();
      }
    }
  };

  const prevStep = () => {
    Keyboard.dismiss();
    
    if (currentStep > 1) {
      animateStep('prev');
      setCurrentStep(currentStep - 1);
    }
  };

  const handleCreateLeague = async () => {
    if (!validateStep(4)) return;
    
    setCreating(true);
    
    try {
      // Simulate API call
      await new Promise(resolve => setTimeout(resolve, 2000));
      
      Alert.alert(
        'League Created!',
        `${settings.name} has been created successfully. You will be the admin of Division 1.`,
        [
          {
            text: 'OK',
            onPress: () => onLeagueCreate?.(settings),
          },
        ]
      );
    } catch (error) {
      Alert.alert('Error', 'Failed to create league. Please try again.');
    } finally {
      setCreating(false);
    }
  };

  const updateSetting = <K extends keyof LeagueSettings>(
    key: K,
    value: LeagueSettings[K]
  ) => {
    setSettings(prev => ({ ...prev, [key]: value }));
    
    // Clear error for this field
    if (errors[key]) {
      setErrors(prev => ({ ...prev, [key]: undefined }));
    }
  };

  const renderStepIndicator = () => (
    <View style={styles.stepIndicator}>
      {[1, 2, 3, 4].map(step => (
        <View
          key={step}
          style={[
            styles.stepDot,
            {
              backgroundColor: step <= currentStep ? theme.colors.primary : theme.colors.border,
            },
          ]}
        />
      ))}
    </View>
  );

  const renderStep1 = () => (
    <View style={styles.stepContent}>
      <Text variant="h5" style={[styles.stepTitle, { color: theme.colors.text }]}>
        League Information
      </Text>
      <Text variant="body2" color="textSecondary" style={styles.stepDescription}>
        Give your promotion/relegation league a name and description.
      </Text>
      
      <Input
        label="League Name"
        value={settings.name}
        onChangeText={(value) => updateSetting('name', value)}
        placeholder="Enter league name"
        error={errors.name}
        maxLength={50}
        style={styles.input}
      />
      
      <Input
        label="Description (Optional)"
        value={settings.description}
        onChangeText={(value) => updateSetting('description', value)}
        placeholder="Describe your league"
        error={errors.description}
        maxLength={200}
        multiline
        numberOfLines={3}
        style={styles.input}
      />
    </View>
  );

  const renderStep2 = () => (
    <View style={styles.stepContent}>
      <Text variant="h5" style={[styles.stepTitle, { color: theme.colors.text }]}>
        League Structure
      </Text>
      <Text variant="body2" color="textSecondary" style={styles.stepDescription}>
        Configure the size and structure of your league.
      </Text>
      
      <View style={styles.inputRow}>
        <View style={styles.inputHalf}>
          <Input
            label="Max Managers"
            value={settings.maxManagers.toString()}
            onChangeText={(value) => updateSetting('maxManagers', parseInt(value) || 0)}
            keyboardType="numeric"
            error={errors.maxManagers}
          />
        </View>
        <View style={styles.inputHalf}>
          <Input
            label="Divisions"
            value={settings.divisionsCount.toString()}
            onChangeText={(value) => updateSetting('divisionsCount', parseInt(value) || 1)}
            keyboardType="numeric"
            error={errors.divisionsCount}
          />
        </View>
      </View>
      
      <View style={styles.previewCard}>
        <Text variant="body2" color="textSecondary">
          Structure Preview:
        </Text>
        <Text variant="body1" style={{ color: theme.colors.text, marginTop: 4 }}>
          {settings.divisionsCount} division{settings.divisionsCount > 1 ? 's' : ''} with ~
          {Math.floor(settings.maxManagers / settings.divisionsCount)} managers each
        </Text>
      </View>
    </View>
  );

  const renderStep3 = () => (
    <View style={styles.stepContent}>
      <Text variant="h5" style={[styles.stepTitle, { color: theme.colors.text }]}>
        Promotion & Relegation
      </Text>
      <Text variant="body2" color="textSecondary" style={styles.stepDescription}>
        Set how many teams get promoted, relegated, or enter playoffs.
      </Text>
      
      <View style={styles.inputRow}>
        <View style={styles.inputThird}>
          <Input
            label="Promotion"
            value={settings.promotionSpots.toString()}
            onChangeText={(value) => updateSetting('promotionSpots', parseInt(value) || 0)}
            keyboardType="numeric"
            error={errors.promotionSpots}
          />
        </View>
        <View style={styles.inputThird}>
          <Input
            label="Playoff"
            value={settings.playoffSpots.toString()}
            onChangeText={(value) => updateSetting('playoffSpots', parseInt(value) || 0)}
            keyboardType="numeric"
            error={errors.playoffSpots}
          />
        </View>
        <View style={styles.inputThird}>
          <Input
            label="Relegation"
            value={settings.relegationSpots.toString()}
            onChangeText={(value) => updateSetting('relegationSpots', parseInt(value) || 0)}
            keyboardType="numeric"
            error={errors.relegationSpots}
          />
        </View>
      </View>
      
      <View style={styles.zonesPreview}>
        <View style={[styles.zoneBar, { backgroundColor: theme.colors.success, flex: settings.promotionSpots }]} />
        <View style={[styles.zoneBar, { backgroundColor: theme.colors.warning, flex: settings.playoffSpots }]} />
        <View style={[styles.zoneBar, { backgroundColor: theme.colors.surface, flex: 5 }]} />
        <View style={[styles.zoneBar, { backgroundColor: theme.colors.error, flex: settings.relegationSpots }]} />
      </View>
      
      <View style={styles.zonesLegend}>
        <Text variant="caption" color="textSecondary">
          <Text style={{ color: theme.colors.success }}>■</Text> Promotion ({settings.promotionSpots}) {' '}
          <Text style={{ color: theme.colors.warning }}>■</Text> Playoff ({settings.playoffSpots}) {' '}
          <Text style={{ color: theme.colors.error }}>■</Text> Relegation ({settings.relegationSpots})
        </Text>
      </View>
    </View>
  );

  const renderStep4 = () => (
    <View style={styles.stepContent}>
      <Text variant="h5" style={[styles.stepTitle, { color: theme.colors.text }]}>
        League Settings
      </Text>
      <Text variant="body2" color="textSecondary" style={styles.stepDescription}>
        Final configuration and privacy settings.
      </Text>
      
      <View style={styles.toggleRow}>
        <View style={styles.toggleInfo}>
          <Text variant="body1" style={{ color: theme.colors.text }}>
            Private League
          </Text>
          <Text variant="caption" color="textSecondary">
            Requires password to join
          </Text>
        </View>
        <TouchableOpacity
          style={[
            styles.toggle,
            { backgroundColor: settings.isPrivate ? theme.colors.primary : theme.colors.border },
          ]}
          onPress={() => updateSetting('isPrivate', !settings.isPrivate)}
        >
          <View
            style={[
              styles.toggleThumb,
              {
                backgroundColor: theme.colors.background,
                transform: [{ translateX: settings.isPrivate ? 18 : 2 }],
              },
            ]}
          />
        </TouchableOpacity>
      </View>
      
      {settings.isPrivate && (
        <Input
          label="Password"
          value={settings.password}
          onChangeText={(value) => updateSetting('password', value)}
          placeholder="Enter league password"
          error={errors.password}
          secureTextEntry
          style={styles.input}
        />
      )}
      
      <View style={styles.inputRow}>
        <View style={styles.inputHalf}>
          <Input
            label="Start Gameweek"
            value={settings.startGameweek.toString()}
            onChangeText={(value) => updateSetting('startGameweek', parseInt(value) || 1)}
            keyboardType="numeric"
            error={errors.startGameweek}
          />
        </View>
        <View style={styles.inputHalf}>
          <Input
            label="Season Length"
            value={settings.seasonLength.toString()}
            onChangeText={(value) => updateSetting('seasonLength', parseInt(value) || 38)}
            keyboardType="numeric"
          />
        </View>
      </View>
      
      <View style={styles.toggleRow}>
        <View style={styles.toggleInfo}>
          <Text variant="body1" style={{ color: theme.colors.text }}>
            Auto Promotion
          </Text>
          <Text variant="caption" color="textSecondary">
            Automatically promote/relegate at season end
          </Text>
        </View>
        <TouchableOpacity
          style={[
            styles.toggle,
            { backgroundColor: settings.autoPromotion ? theme.colors.primary : theme.colors.border },
          ]}
          onPress={() => updateSetting('autoPromotion', !settings.autoPromotion)}
        >
          <View
            style={[
              styles.toggleThumb,
              {
                backgroundColor: theme.colors.background,
                transform: [{ translateX: settings.autoPromotion ? 18 : 2 }],
              },
            ]}
          />
        </TouchableOpacity>
      </View>
      
      <View style={styles.toggleRow}>
        <View style={styles.toggleInfo}>
          <Text variant="body1" style={{ color: theme.colors.text }}>
            Mid-Season Joins
          </Text>
          <Text variant="caption" color="textSecondary">
            Allow new managers to join during the season
          </Text>
        </View>
        <TouchableOpacity
          style={[
            styles.toggle,
            { backgroundColor: settings.allowMidSeasonJoins ? theme.colors.primary : theme.colors.border },
          ]}
          onPress={() => updateSetting('allowMidSeasonJoins', !settings.allowMidSeasonJoins)}
        >
          <View
            style={[
              styles.toggleThumb,
              {
                backgroundColor: theme.colors.background,
                transform: [{ translateX: settings.allowMidSeasonJoins ? 18 : 2 }],
              },
            ]}
          />
        </TouchableOpacity>
      </View>
    </View>
  );

  const renderStepContent = () => {
    switch (currentStep) {
      case 1:
        return renderStep1();
      case 2:
        return renderStep2();
      case 3:
        return renderStep3();
      case 4:
        return renderStep4();
      default:
        return renderStep1();
    }
  };

  return (
    <Card style={[styles.card, style]}>
      <View style={styles.header}>
        <TouchableOpacity onPress={onCancel} style={styles.cancelButton}>
          <Ionicons name="close" size={24} color={theme.colors.textSecondary} />
        </TouchableOpacity>
        <Text variant="h6" style={{ color: theme.colors.text }}>
          Create P/R League
        </Text>
        <View style={styles.placeholder} />
      </View>
      
      {renderStepIndicator()}
      
      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        <Animated.View
          style={[
            styles.stepContainer,
            {
              opacity: fadeAnimation,
              transform: [{ translateX: slideAnimation }],
            },
          ]}
        >
          {renderStepContent()}
        </Animated.View>
      </ScrollView>
      
      <View style={styles.footer}>
        <View style={styles.buttonRow}>
          {currentStep > 1 && (
            <Button
              title="Previous"
              variant="outline"
              onPress={prevStep}
              style={styles.button}
              disabled={creating}
            />
          )}
          
          <Button
            title={currentStep === 4 ? 'Create League' : 'Next'}
            onPress={nextStep}
            style={[styles.button, { flex: currentStep === 1 ? 1 : 0 }]}
            loading={creating}
            icon={
              currentStep === 4 ? (
                <Ionicons name="trophy" size={16} color={theme.colors.background} />
              ) : (
                <Ionicons name="chevron-forward" size={16} color={theme.colors.background} />
              )
            }
          />
        </View>
      </View>
    </Card>
  );
};

const styles = StyleSheet.create({
  card: {
    margin: 16,
    padding: 0,
    maxHeight: '90%',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  cancelButton: {
    padding: 4,
  },
  placeholder: {
    width: 32,
  },
  stepIndicator: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 16,
    gap: 8,
  },
  stepDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  content: {
    flex: 1,
    paddingHorizontal: 16,
  },
  stepContainer: {
    minHeight: 400,
  },
  stepContent: {
    paddingBottom: 20,
  },
  stepTitle: {
    marginBottom: 8,
    textAlign: 'center',
  },
  stepDescription: {
    textAlign: 'center',
    marginBottom: 24,
    lineHeight: 20,
  },
  input: {
    marginBottom: 16,
  },
  inputRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 16,
  },
  inputHalf: {
    flex: 1,
  },
  inputThird: {
    flex: 1,
  },
  previewCard: {
    backgroundColor: '#f8f9fa',
    padding: 16,
    borderRadius: 8,
    marginTop: 8,
  },
  zonesPreview: {
    flexDirection: 'row',
    height: 20,
    borderRadius: 10,
    overflow: 'hidden',
    marginVertical: 16,
  },
  zoneBar: {
    minWidth: 10,
  },
  zonesLegend: {
    alignItems: 'center',
  },
  toggleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    marginBottom: 8,
  },
  toggleInfo: {
    flex: 1,
  },
  toggle: {
    width: 40,
    height: 20,
    borderRadius: 10,
    justifyContent: 'center',
  },
  toggleThumb: {
    width: 16,
    height: 16,
    borderRadius: 8,
  },
  footer: {
    padding: 16,
    borderTopWidth: 1,
    borderTopColor: '#f0f0f0',
  },
  buttonRow: {
    flexDirection: 'row',
    gap: 12,
  },
  button: {
    flex: 1,
  },
});

export default LeagueCreator;