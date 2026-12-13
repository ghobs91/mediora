import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  ScrollView,
  StyleSheet,
  Text,
  ActivityIndicator,
  TouchableOpacity,
  Alert,
  Linking,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Ionicons';
import { LiquidGlassView } from '@callstack/liquid-glass';
import { useSettings, useServices } from '../context';
import { FocusableButton, FocusableInput } from '../components';
import { JellyfinService, SonarrService, RadarrService, LocalMediaService, IPTV_REGIONS, IPTVCountry, TMDBService } from '../services';
import { useDeviceType } from '../hooks/useResponsive';
import { InvitesSection } from './InvitesScreen';
import { AppSettings, BackendMode } from '../types';

type SettingsSection =
  | 'jellyfin'
  | 'backend'
  | 'sonarr'
  | 'radarr'
  | 'livetv'
  | 'localfiles'
  | 'tmdb'
  | 'invites';

export function SettingsScreen() {
  const {
    settings,
    updateJellyfinSettings,
    updateSonarrSettings,
    updateRadarrSettings,
    updateIPTVSettings,
    updateLocalFilesSettings,
    updateTMDBSettings,
    updateBackendMode,
    updateMediarrServer,
    clearJellyfinSettings,
  } = useSettings();
  const { isJellyfinConnected, isSonarrConnected, isRadarrConnected, isLocalFilesEnabled } =
    useServices();
  const { isMobile } = useDeviceType();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<any>();

  const [activeSection, setActiveSection] = useState<SettingsSection>('jellyfin');

  const hasIPTVCountries = (settings.iptv?.selectedCountries?.length ?? 0) > 0;

  // In mediora-server mode the unified backend replaces Sonarr/Radarr.
  const showLegacyArr = settings.backendMode !== 'mediarr-server';

  // If the mode flips while a legacy section is open (e.g. via invite
  // redeem), fall back to the backend section instead of a blank screen.
  useEffect(() => {
    if (!showLegacyArr && (activeSection === 'sonarr' || activeSection === 'radarr')) {
      setActiveSection('backend');
    }
  }, [showLegacyArr, activeSection]);

  const dynamicStyles = {
    contentContainer: {
      paddingTop: isMobile ? insets.top + 72 : 48, // Account for header bar on mobile
      paddingBottom: isMobile ? insets.bottom + 24 : 48,
    },
    tabsContainer: {
      paddingHorizontal: isMobile ? 16 : 48,
      flexWrap: isMobile ? 'wrap' as const : 'nowrap' as const,
      gap: isMobile ? 8 : 0,
    },
    sectionContent: {
      paddingHorizontal: isMobile ? 16 : 48,
      paddingBottom: isMobile ? 24 : 48,
    },
  };

  return (
    <View style={styles.wrapper}>
      {/* Mobile Back Button */}
      {isMobile && (
        <View style={[styles.backButtonContainer, { top: insets.top + 8 }]}>
          <LiquidGlassView
            style={styles.backButtonGlass}
            effect="regular"
            tintColor="rgba(255, 255, 255, 0.25)">
            <TouchableOpacity
              style={styles.backButton}
              onPress={() => navigation.goBack()}
              activeOpacity={0.7}>
              <Icon name="arrow-back" size={28} color="rgba(60, 60, 67, 0.85)" />
            </TouchableOpacity>
          </LiquidGlassView>
        </View>
      )}

      <ScrollView style={styles.container} contentContainerStyle={dynamicStyles.contentContainer}>
        {/* Section Tabs */}
        <View style={[styles.tabsContainer, dynamicStyles.tabsContainer]}>
          <SettingsTab
            title="Jellyfin"
            isSelected={activeSection === 'jellyfin'}
            isConnected={isJellyfinConnected}
            onPress={() => setActiveSection('jellyfin')}
            isMobile={isMobile}
          />
          <SettingsTab
            title="Backend"
            isSelected={activeSection === 'backend'}
            isConnected={false}
            onPress={() => setActiveSection('backend')}
            isMobile={isMobile}
          />
          {showLegacyArr && (
            <SettingsTab
              title="Sonarr"
              isSelected={activeSection === 'sonarr'}
              isConnected={isSonarrConnected}
              onPress={() => setActiveSection('sonarr')}
              isMobile={isMobile}
            />
          )}
          {showLegacyArr && (
            <SettingsTab
              title="Radarr"
              isSelected={activeSection === 'radarr'}
              isConnected={isRadarrConnected}
              onPress={() => setActiveSection('radarr')}
              isMobile={isMobile}
            />
          )}
          <SettingsTab
            title="Live TV"
            isSelected={activeSection === 'livetv'}
            isConnected={hasIPTVCountries}
            onPress={() => setActiveSection('livetv')}
            isMobile={isMobile}
          />
          <SettingsTab
            title="Local Files"
            isSelected={activeSection === 'localfiles'}
            isConnected={isLocalFilesEnabled}
            onPress={() => setActiveSection('localfiles')}
            isMobile={isMobile}
          />
          <SettingsTab
            title="TMDB"
            isSelected={activeSection === 'tmdb'}
            isConnected={!!settings.tmdb?.apiKey}
            onPress={() => setActiveSection('tmdb')}
            isMobile={isMobile}
          />
          {isJellyfinConnected && (
            <SettingsTab
              title="Invites"
              isSelected={activeSection === 'invites'}
              isConnected={false}
              onPress={() => setActiveSection('invites')}
              isMobile={isMobile}
            />
          )}
        </View>

        {/* Section Content */}
        <View style={[styles.sectionContent, dynamicStyles.sectionContent]}>
          {activeSection === 'jellyfin' && (
            <JellyfinSettings
              settings={settings.jellyfin}
              onUpdate={updateJellyfinSettings}
              onClear={clearJellyfinSettings}
            />
          )}
          {activeSection === 'backend' && (
            <BackendSettings
              backendMode={settings.backendMode}
              mediarrServer={settings.mediarrServer}
              onUpdateBackendMode={updateBackendMode}
              onUpdateMediarrServer={updateMediarrServer}
            />
          )}
          {activeSection === 'sonarr' && showLegacyArr && (
            <SonarrSettings
              settings={settings.sonarr}
              onUpdate={updateSonarrSettings}
            />
          )}
          {activeSection === 'radarr' && showLegacyArr && (
            <RadarrSettings
              settings={settings.radarr}
              onUpdate={updateRadarrSettings}
            />
          )}
          {activeSection === 'livetv' && (
            <LiveTVSettings
              settings={settings.iptv}
              onUpdate={updateIPTVSettings}
            />
          )}
          {activeSection === 'localfiles' && (
            <LocalFilesSettings
              settings={settings.localFiles}
              onUpdate={updateLocalFilesSettings}
            />
          )}
          {activeSection === 'tmdb' && (
            <TMDBSettings
              settings={settings.tmdb}
              onUpdate={updateTMDBSettings}
            />
          )}
          {activeSection === 'invites' && <InvitesSection />}
        </View>
      </ScrollView>
    </View>
  );
}

interface SettingsTabProps {
  title: string;
  isSelected: boolean;
  isConnected: boolean;
  onPress: () => void;
  isMobile?: boolean;
}

function SettingsTab({
  title,
  isSelected,
  isConnected,
  onPress,
  isMobile = false,
}: SettingsTabProps) {
  const titleContent = isConnected ? (
    <View style={styles.tabTitleContainer}>
      <Text style={[styles.tabTitleText, isMobile && styles.tabTitleTextMobile]}>{title}</Text>
      <Icon name="checkmark-circle" size={isMobile ? 14 : 18} color="#30d158" style={styles.tabCheckIcon} />
    </View>
  ) : title;

  return (
    <FocusableButton
      title={titleContent}
      onPress={onPress}
      variant={isSelected ? 'primary' : 'secondary'}
      size={isMobile ? 'small' : 'medium'}
      style={isMobile ? styles.tabMobile : styles.tab}
    />
  );
}

// Jellyfin Settings Section
interface JellyfinSettingsProps {
  settings: {
    serverUrl: string;
    accessToken: string;
    userId: string;
    serverId: string;
    deviceId: string;
  } | null;
  onUpdate: (settings: {
    serverUrl: string;
    accessToken: string;
    userId: string;
    serverId: string;
    deviceId: string;
  } | null) => Promise<void>;
  onClear: () => Promise<void>;
}

function JellyfinSettings({ settings, onUpdate, onClear }: JellyfinSettingsProps) {
  const [serverUrl, setServerUrl] = useState('');
  const [quickConnectCode, setQuickConnectCode] = useState<string | null>(null);
  const [_quickConnectSecret, setQuickConnectSecret] = useState<string | null>(null);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loginMethod, setLoginMethod] = useState<'quickconnect' | 'manual'>('quickconnect');
  const [isConnecting, setIsConnecting] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [isDiscovering, setIsDiscovering] = useState(false);
  const [discoveryProgress, setDiscoveryProgress] = useState({ current: 0, total: 0 });
  const [discoveredServers, setDiscoveredServers] = useState<Array<{address: string; name: string; id: string}>>([]);
  const [error, setError] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<string | null>(null);
  const pollingRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const isConnected = !!settings?.accessToken;

  const handleUseDemoServer = () => {
    const demoServerUrl = 'https://demo.jellyfin.org/stable';
    setServerUrl(demoServerUrl);
    setUsername('demo');
    setPassword('');
    setLoginMethod('manual');
    setError(null);
    setTestResult(null);
    setDiscoveredServers([]);
    
    Alert.alert(
      'Demo Server Configured',
      'Demo server URL and credentials have been set.\n\nClick "Test Connection" to verify, then click "Login" to connect.\n\n• Username: demo\n• Password: (leave empty)',
      [{ text: 'OK' }]
    );
  };

  const handleDiscoverServers = async () => {
    setIsDiscovering(true);
    setError(null);
    setDiscoveredServers([]);
    setDiscoveryProgress({ current: 0, total: 0 });
    
    try {
      console.log('[Settings] Starting server discovery...');
      const servers = await JellyfinService.discoverServers(
        15000, // 15 second timeout
        (current, total) => {
          setDiscoveryProgress({ current, total });
        }
      );
      setDiscoveredServers(servers);
      
      if (servers.length === 0) {
        setError('No servers found. Make sure Jellyfin is running and accessible on your network.');
      } else {
        console.log('[Settings] Found servers:', servers);
      }
    } catch (err) {
      console.error('[Settings] Discovery error:', err);
      setError('Server discovery failed');
    } finally {
      setIsDiscovering(false);
      setDiscoveryProgress({ current: 0, total: 0 });
    }
  };

  const handleSelectServer = (server: {address: string; name: string; id: string}) => {
    setServerUrl(server.address);
    setDiscoveredServers([]);
    setTestResult(null);
    setError(null);
  };

  const handleTestConnection = async () => {
    if (!serverUrl.trim()) {
      setError('Please enter a server URL');
      return;
    }

    let normalizedUrl = serverUrl.trim();
    if (!normalizedUrl.startsWith('http://') && !normalizedUrl.startsWith('https://')) {
      normalizedUrl = 'http://' + normalizedUrl;
    }

    setIsTesting(true);
    setError(null);
    setTestResult(null);

    try {
      console.log('[Settings] Testing connection to:', normalizedUrl);
      const testUrl = `${normalizedUrl}/System/Info/Public`;
      console.log('[Settings] Fetching:', testUrl);
      
      // Add timeout to fetch
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 10000);
      
      const response = await fetch(testUrl, {
        method: 'GET',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
      });

      clearTimeout(timeoutId);
      console.log('[Settings] Response status:', response.status);
      console.log('[Settings] Response headers:', JSON.stringify([...response.headers.entries()]));
      
      // Check content type - if HTML is returned, server may be redirecting
      const contentType = response.headers.get('content-type') || '';
      
      if (response.ok) {
        const responseText = await response.text();
        
        // Check if we got HTML instead of JSON
        if (contentType.includes('text/html') || responseText.includes('<!DOCTYPE') || responseText.includes('<html')) {
          setError('Server returned HTML instead of JSON.\n\nTry using HTTPS instead of HTTP.');
          setTestResult('⚠ Server redirecting to HTML page');
        } else {
          const data = JSON.parse(responseText);
          console.log('[Settings] Server info:', data);
          setTestResult(`✓ Connected to Jellyfin ${data.Version || 'server'}\nServer Name: ${data.ServerName || 'Unknown'}`);
        }
      } else {
        const text = await response.text();
        console.log('[Settings] Error response body:', text);
        
        // Check if error is HTML
        if (contentType.includes('text/html') || text.includes('<!DOCTYPE') || text.includes('<html')) {
          setError('Server returned HTML page. Try using HTTPS instead of HTTP.');
          setTestResult('⚠ Server redirecting');
        } else {
          setTestResult(`⚠ Server responded with status ${response.status}`);
        }
      }
    } catch (err) {
      console.error('[Settings] Test connection error details:', {
        name: err instanceof Error ? err.name : 'Unknown',
        message: err instanceof Error ? err.message : String(err),
        stack: err instanceof Error ? err.stack : undefined,
      });
      
      let errorMsg = 'Connection test failed';
      if (err instanceof Error) {
        if (err.name === 'AbortError') {
          errorMsg = 'Connection timed out after 10 seconds';
        } else if (err.message.includes('Network request failed')) {
          errorMsg = 'Network request failed. Try:\n• Check server is accessible from Safari\n• Verify Tailscale is running\n• Try local IP instead (192.168.x.x)';
        } else {
          errorMsg = err.message;
        }
      }
      
      setError(errorMsg);
      setTestResult('✗ Cannot reach server');
    } finally {
      setIsTesting(false);
    }
  };

  const handleConnect = async () => {
    if (!serverUrl.trim()) {
      setError('Please enter a server URL');
      return;
    }

    // Validate and normalize URL
    let normalizedUrl = serverUrl.trim();
    if (!normalizedUrl.startsWith('http://') && !normalizedUrl.startsWith('https://')) {
      normalizedUrl = 'http://' + normalizedUrl;
    }

    setIsConnecting(true);
    setError(null);
    setTestResult(null);

    try {
      console.log('[Settings] Connecting to Jellyfin server:', normalizedUrl);
      const service = new JellyfinService(normalizedUrl);
      const initResponse = await service.initiateQuickConnect();

      setQuickConnectCode(initResponse.Code);
      setQuickConnectSecret(initResponse.Secret);

      // Start polling for authentication
      pollingRef.current = setInterval(async () => {
        try {
          const status = await service.checkQuickConnectStatus(
            initResponse.Secret,
          );

          if (status.Authenticated) {
            clearInterval(pollingRef.current!);
            pollingRef.current = null;

            const authResponse = await service.authenticateWithQuickConnect(
              initResponse.Secret,
            );

            await onUpdate({
              serverUrl: normalizedUrl,
              accessToken: authResponse.AccessToken,
              userId: authResponse.User.Id,
              serverId: authResponse.ServerId,
              deviceId: service.getDeviceId(),
            });

            setQuickConnectCode(null);
            setQuickConnectSecret(null);
            setIsConnecting(false);
          }
        } catch (pollError) {
          console.error('Polling error:', pollError);
        }
      }, 2000);

      // Stop polling after 5 minutes
      setTimeout(() => {
        if (pollingRef.current) {
          clearInterval(pollingRef.current);
          pollingRef.current = null;
          setQuickConnectCode(null);
          setQuickConnectSecret(null);
          setIsConnecting(false);
          setError('Quick Connect timed out. Please try again.');
        }
      }, 5 * 60 * 1000);
    } catch (err) {
      console.error('[Settings] Connection error:', err);
      setIsConnecting(false);
      setQuickConnectCode(null);
      setQuickConnectSecret(null);
      setError(err instanceof Error ? err.message : 'Failed to connect');
    }
  };

  const handleManualLogin = async () => {
    if (!serverUrl.trim()) {
      setError('Please enter a server URL');
      return;
    }

    if (!username.trim()) {
      setError('Please enter a username');
      return;
    }

    // Validate and normalize URL
    let normalizedUrl = serverUrl.trim();
    if (!normalizedUrl.startsWith('http://') && !normalizedUrl.startsWith('https://')) {
      normalizedUrl = 'http://' + normalizedUrl;
    }

    setIsConnecting(true);
    setError(null);
    setTestResult(null);

    try {
      console.log('[Settings] Logging in with username/password to:', normalizedUrl);
      const service = new JellyfinService(normalizedUrl);
      const authResponse = await service.authenticateByName(username.trim(), password.trim());

      await onUpdate({
        serverUrl: normalizedUrl,
        accessToken: authResponse.AccessToken,
        userId: authResponse.User.Id,
        serverId: authResponse.ServerId,
        deviceId: service.getDeviceId(),
      });

      setIsConnecting(false);
      setUsername('');
      setPassword('');
    } catch (err) {
      console.error('[Settings] Login error:', err);
      setIsConnecting(false);
      setError(err instanceof Error ? err.message : 'Failed to login');
    }
  };

  const handleDisconnect = async () => {
    if (pollingRef.current) {
      clearInterval(pollingRef.current);
      pollingRef.current = null;
    }
    await onClear();
    setQuickConnectCode(null);
    setQuickConnectSecret(null);
    setServerUrl('');
  };

  useEffect(() => {
    return () => {
      if (pollingRef.current) {
        clearInterval(pollingRef.current);
      }
    };
  }, []);

  if (isConnected) {
    return (
      <View style={styles.sectionForm}>
        <View style={styles.connectedInfo}>
          <Text style={styles.connectedLabel}>Connected to Jellyfin</Text>
          <Text style={styles.connectedValue}>{settings.serverUrl}</Text>
        </View>
        <FocusableButton
          title="Disconnect"
          onPress={handleDisconnect}
          variant="danger"
          size="large"
        />
      </View>
    );
  }

  if (quickConnectCode) {
    return (
      <View style={styles.sectionForm}>
        <Text style={styles.quickConnectTitle}>Quick Connect Code</Text>
        <Text style={styles.quickConnectCode}>{quickConnectCode}</Text>
        <Text style={styles.quickConnectInstructions}>
          Enter this code in your Jellyfin dashboard under:{'\n'}
          Settings → Quick Connect → Enter Code
        </Text>
        <ActivityIndicator
          size="large"
          color="#fff"
          style={styles.spinner}
        />
        <Text style={styles.waitingText}>Waiting for authorization...</Text>
        <FocusableButton
          title="Cancel"
          onPress={() => {
            if (pollingRef.current) {
              clearInterval(pollingRef.current);
              pollingRef.current = null;
            }
            setQuickConnectCode(null);
            setQuickConnectSecret(null);
            setIsConnecting(false);
          }}
          variant="secondary"
          size="medium"
        />
      </View>
    );
  }

  return (
    <View style={styles.sectionForm}>
      {/* Section 1: Server Connection */}
      <View style={styles.settingsSection}>
        <View style={styles.sectionHeader}>
          <Icon name="server-outline" size={24} color="rgba(10, 132, 255, 0.95)" />
          <Text style={styles.sectionTitle}>Server Connection</Text>
        </View>
        <Text style={styles.sectionDescription}>
          Choose how to connect to your Jellyfin server
        </Text>

        {/* Demo Server Button */}
        <View style={styles.demoContainer}>
          <FocusableButton
            title="Use Demo Server"
            onPress={handleUseDemoServer}
            disabled={isConnecting || isTesting}
            variant="secondary"
            size="medium"
            icon="flask"
          />
          <Text style={styles.demoHint}>
            Configure the public Jellyfin demo server for testing
          </Text>
        </View>

        {/* Server Discovery */}
        <View style={styles.discoveryContainer}>
          <FocusableButton
            title="Scan Local Network"
            onPress={handleDiscoverServers}
            loading={isDiscovering}
            disabled={isDiscovering || isConnecting || isTesting}
            variant="secondary"
            size="medium"
            icon="scan"
          />
          {isDiscovering && (
            <View>
              <Text style={styles.discoveryText}>
                Scanning network... {discoveryProgress.total > 0 && `(${discoveryProgress.current}/${discoveryProgress.total})`}
              </Text>
              <Text style={styles.discoveryHint}>
                This may take 10-15 seconds
              </Text>
            </View>
          )}
        </View>

        {/* Discovered Servers List */}
        {discoveredServers.length > 0 && (
          <View style={styles.discoveredServersContainer}>
            <Text style={styles.discoveredServersTitle}>Found Servers:</Text>
            {discoveredServers.map((server) => (
              <FocusableButton
                key={server.id}
                title={
                  <View style={styles.serverItemContent}>
                    <Icon name="server" size={20} color="#fff" style={styles.serverIcon} />
                    <View style={styles.serverInfo}>
                      <Text style={styles.serverName}>{server.name}</Text>
                      <Text style={styles.serverAddress}>{server.address}</Text>
                    </View>
                  </View>
                }
                onPress={() => handleSelectServer(server)}
                variant="secondary"
                size="medium"
                style={styles.serverItem}
              />
            ))}
          </View>
        )}

        <Text style={styles.orText}>or enter manually:</Text>

        <FocusableInput
          label="Server URL"
          value={serverUrl}
          onChangeText={setServerUrl}
          placeholder="http://192.168.1.100:8096"
          autoCapitalize="none"
          autoCorrect={false}
          error={error || undefined}
        />
        {testResult && (
          <View style={styles.testResultContainer}>
            <Icon
              name={testResult.startsWith('✓') ? 'checkmark-circle' : testResult.startsWith('✗') ? 'close-circle' : 'warning'}
              size={24}
              color={testResult.startsWith('✓') ? '#30d158' : '#ff453a'}
              style={styles.testResultIcon}
            />
            <Text style={[styles.testResult, testResult.startsWith('✓') ? styles.testSuccess : null]}>
              {testResult.replace(/^[✓✗⚠]\s*/, '')}
            </Text>
          </View>
        )}
        <FocusableButton
          title="Test Connection"
          onPress={handleTestConnection}
          loading={isTesting}
          disabled={isTesting || isConnecting}
          variant="secondary"
          size="medium"
        />
      </View>

      {/* Section Divider */}
      <View style={styles.sectionDivider} />

      {/* Section 2: Login Credentials */}
      <View style={styles.settingsSection}>
        <View style={styles.sectionHeader}>
          <Icon name="key-outline" size={24} color="rgba(10, 132, 255, 0.95)" />
          <Text style={styles.sectionTitle}>Login Credentials</Text>
        </View>
        <Text style={styles.sectionDescription}>
          Authenticate with your Jellyfin account
        </Text>

        {/* Login Method Selection */}
        <View style={styles.loginMethodContainer}>
          <Text style={styles.loginMethodLabel}>Choose authentication method:</Text>
          <View style={styles.loginMethodButtons}>
            <FocusableButton
              title="Quick Connect"
              onPress={() => setLoginMethod('quickconnect')}
              variant={loginMethod === 'quickconnect' ? 'primary' : 'secondary'}
              size="medium"
              style={styles.loginMethodButton}
            />
            <FocusableButton
              title="Username & Password"
              onPress={() => setLoginMethod('manual')}
              variant={loginMethod === 'manual' ? 'primary' : 'secondary'}
              size="medium"
              style={styles.loginMethodButton}
            />
          </View>
        </View>

        {/* Quick Connect Method */}
        {loginMethod === 'quickconnect' && (
          <View style={styles.loginMethodContent}>
            <Text style={styles.loginMethodDescription}>
              Use Quick Connect to authenticate without entering your password. 
              You'll receive a code to enter in your Jellyfin dashboard.
            </Text>
            <FocusableButton
              title="Connect with Quick Connect"
              onPress={handleConnect}
              loading={isConnecting}
              disabled={isConnecting || isTesting || !serverUrl.trim()}
              size="medium"
            />
          </View>
        )}

        {/* Manual Login Method */}
        {loginMethod === 'manual' && (
          <View style={styles.loginMethodContent}>
            <Text style={styles.loginMethodDescription}>
              Enter your Jellyfin username and password to authenticate.
            </Text>
            <FocusableInput
              label="Username"
              value={username}
              onChangeText={setUsername}
              placeholder="Enter your username"
              autoCapitalize="none"
              autoCorrect={false}
            />
            <FocusableInput
              label="Password"
              value={password}
              onChangeText={setPassword}
              placeholder="Enter your password"
              autoCapitalize="none"
              autoCorrect={false}
              secureTextEntry
            />
            <FocusableButton
              title="Login"
              onPress={handleManualLogin}
              loading={isConnecting}
              disabled={isConnecting || isTesting || !serverUrl.trim() || !username.trim()}
              size="medium"
            />
          </View>
        )}
      </View>
    </View>
  );
}

// Mediora Server Backend Settings Section
interface BackendSettingsProps {
  backendMode: AppSettings['backendMode'];
  mediarrServer: AppSettings['mediarrServer'];
  onUpdateBackendMode: (mode: AppSettings['backendMode']) => Promise<void>;
  onUpdateMediarrServer: (
    config: AppSettings['mediarrServer'],
  ) => Promise<void>;
}

function BackendSettings({
  backendMode,
  mediarrServer,
  onUpdateBackendMode,
  onUpdateMediarrServer,
}: BackendSettingsProps) {
  const [mode, setMode] = useState<BackendMode>(backendMode ?? 'mediarr');
  const [serverUrl, setServerUrl] = useState(mediarrServer?.serverUrl || '');
  const [apiKey, setApiKey] = useState(mediarrServer?.apiKey || '');
  const [isTesting, setIsTesting] = useState(false);
  const [testResult, setTestResult] = useState<boolean | null>(null);
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [isSaving, setIsSaving] = useState(false);

  // When switching to the mediora-server backend, prefill from saved config.
  const handleModeSwitch = async (nextMode: BackendMode) => {
    setMode(nextMode);
    if (nextMode === 'mediarr-server' && mediarrServer) {
      setServerUrl(mediarrServer.serverUrl);
      setApiKey(mediarrServer.apiKey);
    }
    await onUpdateBackendMode(nextMode);
  };

  const normalizeUrl = (value: string) => {
    const trimmed = value.trim();
    if (!trimmed.startsWith('http://') && !trimmed.startsWith('https://')) {
      return `http://${trimmed}`;
    }
    return trimmed;
  };

  const handleTest = async () => {
    if (!serverUrl.trim() || !apiKey.trim()) return;

    setIsTesting(true);
    setTestResult(null);
    setErrorMessage('');

    try {
      const normalizedUrl = normalizeUrl(serverUrl);
      const service = new SonarrService(normalizedUrl, apiKey.trim());
      const result = await service.testConnection();
      setTestResult(result);

      if (!result) {
        setErrorMessage(
          'Connection failed. Verify the URL and API key for your mediora-server.',
        );
      }
    } catch (error) {
      console.error('[Backend] Test error:', error);
      setTestResult(false);
      setErrorMessage('Network error. Server may not be reachable.');
    } finally {
      setIsTesting(false);
    }
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      if (serverUrl.trim() && apiKey.trim()) {
        await onUpdateMediarrServer({
          serverUrl: normalizeUrl(serverUrl),
          apiKey: apiKey.trim(),
        });
        setErrorMessage('');
        setTestResult(null);
      } else {
        await onUpdateMediarrServer(null);
      }
    } catch (error) {
      console.error('[Backend] Failed to save settings:', error);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <View style={styles.sectionForm}>
      <Text style={styles.sectionDescription}>
        Choose how this device reaches the TV + movies backend. The mediora-server
        is a single instance that speaks both the Sonarr and Radarr v3
        APIs; legacy mode uses separate Sonarr and Radarr servers.
      </Text>

      <View style={styles.loginMethodContainer}>
        <Text style={styles.loginMethodLabel}>Backend:</Text>
        <View style={styles.loginMethodButtons}>
          <FocusableButton
            title="Legacy"
            onPress={() => handleModeSwitch('mediarr')}
            variant={mode === 'mediarr' ? 'primary' : 'secondary'}
            size="medium"
            style={styles.loginMethodButton}
          />
          <FocusableButton
            title="Mediora Server"
            onPress={() => handleModeSwitch('mediarr-server')}
            variant={mode === 'mediarr-server' ? 'primary' : 'secondary'}
            size="medium"
            style={styles.loginMethodButton}
          />
        </View>
      </View>

      {mode === 'mediarr-server' && (
        <>
          <Text style={styles.sectionDescription}>
            Enter the mediora-server URL and its single API key.
          </Text>
          <FocusableInput
            label="Server URL"
            value={serverUrl}
            onChangeText={setServerUrl}
            placeholder="http://localhost:8787"
            autoCapitalize="none"
            autoCorrect={false}
          />
          <FocusableInput
            label="API Key"
            value={apiKey}
            onChangeText={setApiKey}
            placeholder="Enter your mediora-server API key"
            autoCapitalize="none"
            autoCorrect={false}
            secureTextEntry
          />
          {errorMessage !== '' && (
            <Text style={styles.testFailure}>{errorMessage}</Text>
          )}
          {testResult !== null && (
            <Text
              style={[
                styles.testResult,
                testResult ? styles.testSuccess : styles.testFailure,
              ]}>
              {testResult ? 'Connection successful!' : 'Connection failed'}
            </Text>
          )}
          <View style={styles.buttonRow}>
            <FocusableButton
              title="Test Connection"
              onPress={handleTest}
              loading={isTesting}
              variant="secondary"
              size="medium"
            />
            <FocusableButton
              title="Save"
              onPress={handleSave}
              loading={isSaving}
              size="medium"
            />
          </View>
        </>
      )}
    </View>
  );
}

// Sonarr Settings Section
interface SonarrSettingsProps {
  settings: {
    serverUrl: string;
    apiKey: string;
    rootFolderPath: string;
    qualityProfileId: number;
  } | null;
  onUpdate: (
    settings: {
      serverUrl: string;
      apiKey: string;
      rootFolderPath: string;
      qualityProfileId: number;
    } | null,
  ) => Promise<void>;
}

function SonarrSettings({ settings, onUpdate }: SonarrSettingsProps) {
  const { settings: allSettings } = useSettings();
  const [serverUrl, setServerUrl] = useState(settings?.serverUrl || '');
  const [apiKey, setApiKey] = useState(settings?.apiKey || '');
  const [rootFolderPath, setRootFolderPath] = useState(
    settings?.rootFolderPath || '',
  );
  const [qualityProfileId, setQualityProfileId] = useState(
    settings?.qualityProfileId?.toString() || '1',
  );
  const [isSaving, setIsSaving] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [testResult, setTestResult] = useState<boolean | null>(null);
  const [errorMessage, setErrorMessage] = useState<string>('');

  // Prefill server URL from Jellyfin if empty
  useEffect(() => {
    if (!serverUrl && allSettings.jellyfin?.serverUrl) {
      try {
        // Extract protocol and host from Jellyfin URL
        const jellyfinUrl = allSettings.jellyfin.serverUrl;
        const match = jellyfinUrl.match(/^(https?:\/\/[^:]+)(:\d+)?/);
        if (match) {
          const baseUrl = `${match[1]}:8989`;
          setServerUrl(baseUrl);
        }
      } catch (err) {
        console.log('[Sonarr] Could not parse Jellyfin URL:', err);
      }
    }
  }, [allSettings.jellyfin?.serverUrl, serverUrl]);

  const handleTest = async () => {
    if (!serverUrl.trim() || !apiKey.trim()) return;

    setIsTesting(true);
    setTestResult(null);
    setErrorMessage('');

    try {
      let normalizedUrl = serverUrl.trim();
      if (!normalizedUrl.startsWith('http://') && !normalizedUrl.startsWith('https://')) {
        normalizedUrl = 'http://' + normalizedUrl;
      }
      
      console.log('[Settings] Testing Sonarr connection:', { url: normalizedUrl, apiKey: apiKey.substring(0, 8) + '...' });
      console.log('[Settings] API Key full length:', apiKey.trim().length);
      console.log('[Settings] API Key has spaces:', apiKey !== apiKey.trim());
      
      const service = new SonarrService(normalizedUrl, apiKey.trim());
      const result = await service.testConnection();
      
      console.log('[Settings] Sonarr test result:', result);
      setTestResult(result);

      if (result) {
        // Auto-populate root folder and quality profile
        const [rootFolders, qualityProfiles] = await Promise.all([
          service.getRootFolders(),
          service.getQualityProfiles(),
        ]);

        if (rootFolders.length > 0 && !rootFolderPath) {
          setRootFolderPath(rootFolders[0].path);
        }
        if (qualityProfiles.length > 0 && !qualityProfileId) {
          setQualityProfileId(qualityProfiles[0].id.toString());
        }
        
        // Auto-save settings after successful test
        if (rootFolders.length > 0 || qualityProfiles.length > 0) {
          await onUpdate({
            serverUrl: serverUrl.trim(),
            apiKey: apiKey.trim(),
            rootFolderPath: rootFolders.length > 0 ? rootFolders[0].path : rootFolderPath.trim(),
            qualityProfileId: qualityProfiles.length > 0 ? qualityProfiles[0].id : (parseInt(qualityProfileId, 10) || 1),
          });
        }
      } else {
        setErrorMessage('Connection failed. Verify the API key is copied exactly from Sonarr Settings → General → Security → API Key');
      }
    } catch (error) {
      console.error('[Settings] Sonarr test error:', error);
      setTestResult(false);
      setErrorMessage('Network error. Server may not be reachable.');
    } finally {
      setIsTesting(false);
    }
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      if (serverUrl.trim() && apiKey.trim()) {
        let normalizedUrl = serverUrl.trim();
        if (!normalizedUrl.startsWith('http://') && !normalizedUrl.startsWith('https://')) {
          normalizedUrl = 'http://' + normalizedUrl;
        }
        let finalRootFolderPath = rootFolderPath.trim();
        try {
          const service = new SonarrService(normalizedUrl, apiKey.trim());
          const rootFolders = await service.getRootFolders();
          if (rootFolders.length > 0) {
            finalRootFolderPath = rootFolders[0].path;
            setRootFolderPath(finalRootFolderPath);
          }
        } catch (err) {
          console.warn('[Sonarr] Could not fetch root folders on save:', err);
        }
        await onUpdate({
          serverUrl: normalizedUrl,
          apiKey: apiKey.trim(),
          rootFolderPath: finalRootFolderPath,
          qualityProfileId: parseInt(qualityProfileId, 10) || 1,
        });
      } else {
        await onUpdate(null);
      }
    } catch (error) {
      console.error('Failed to save Sonarr settings:', error);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <View style={styles.sectionForm}>
      <Text style={styles.sectionDescription}>
        Connect to Sonarr to request TV shows for download
      </Text>
      <FocusableInput
        label="Server URL"
        value={serverUrl}
        onChangeText={setServerUrl}
        placeholder="http://localhost:8989"
        autoCapitalize="none"
        autoCorrect={false}
      />
      <FocusableInput
        label="API Key"
        value={apiKey}
        onChangeText={setApiKey}
        placeholder="Enter your Sonarr API key"
        autoCapitalize="none"
        autoCorrect={false}
        secureTextEntry
      />
      <FocusableInput
        label="Root Folder Path"
        value={rootFolderPath}
        onChangeText={setRootFolderPath}
        placeholder="/tv"
        autoCapitalize="none"
        autoCorrect={false}
      />
      {/* Quality Profile ID is now handled automatically and not shown to the user */}
      {errorMessage !== '' && (
        <Text style={styles.testFailure}>
          {errorMessage}
        </Text>
      )}
      {testResult !== null && (
        <Text
          style={[
            styles.testResult,
            testResult ? styles.testSuccess : styles.testFailure,
          ]}>
          {testResult ? 'Connection successful!' : 'Connection failed'}
        </Text>
      )}
      <View style={styles.buttonRow}>
        <FocusableButton
          title="Test Connection"
          onPress={handleTest}
          loading={isTesting}
          variant="secondary"
          size="medium"
        />
        <FocusableButton
          title="Save"
          onPress={handleSave}
          loading={isSaving}
          size="medium"
        />
      </View>
    </View>
  );
}

// Radarr Settings Section
interface RadarrSettingsProps {
  settings: {
    serverUrl: string;
    apiKey: string;
    rootFolderPath: string;
    qualityProfileId: number;
  } | null;
  onUpdate: (
    settings: {
      serverUrl: string;
      apiKey: string;
      rootFolderPath: string;
      qualityProfileId: number;
    } | null,
  ) => Promise<void>;
}

function RadarrSettings({ settings, onUpdate }: RadarrSettingsProps) {
  const { settings: allSettings } = useSettings();
  const [serverUrl, setServerUrl] = useState(settings?.serverUrl || '');
  const [apiKey, setApiKey] = useState(settings?.apiKey || '');
  const [rootFolderPath, setRootFolderPath] = useState(
    settings?.rootFolderPath || '',
  );
  const [qualityProfileId, setQualityProfileId] = useState(
    settings?.qualityProfileId?.toString() || '1',
  );
  const [isSaving, setIsSaving] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [testResult, setTestResult] = useState<boolean | null>(null);
  const [errorMessage, setErrorMessage] = useState<string>('');

  // Prefill server URL from Jellyfin if empty
  useEffect(() => {
    if (!serverUrl && allSettings.jellyfin?.serverUrl) {
      try {
        // Extract protocol and host from Jellyfin URL
        const jellyfinUrl = allSettings.jellyfin.serverUrl;
        const match = jellyfinUrl.match(/^(https?:\/\/[^:]+)(:\d+)?/);
        if (match) {
          const baseUrl = `${match[1]}:7878`;
          setServerUrl(baseUrl);
        }
      } catch (err) {
        console.log('[Radarr] Could not parse Jellyfin URL:', err);
      }
    }
  }, [allSettings.jellyfin?.serverUrl, serverUrl]);

  const handleTest = async () => {
    if (!serverUrl.trim() || !apiKey.trim()) return;

    setIsTesting(true);
    setTestResult(null);
    setErrorMessage('');

    try {
      let normalizedUrl = serverUrl.trim();
      if (!normalizedUrl.startsWith('http://') && !normalizedUrl.startsWith('https://')) {
        normalizedUrl = 'http://' + normalizedUrl;
      }
      
      console.log('[Settings] Testing Radarr connection:', { url: normalizedUrl, apiKey: apiKey.substring(0, 8) + '...' });
      
      const service = new RadarrService(normalizedUrl, apiKey.trim());
      const result = await service.testConnection();
      
      console.log('[Settings] Radarr test result:', result);
      setTestResult(result);

      if (result) {
        // Auto-populate root folder and quality profile
        const [rootFolders, qualityProfiles] = await Promise.all([
          service.getRootFolders(),
          service.getQualityProfiles(),
        ]);

        if (rootFolders.length > 0 && !rootFolderPath) {
          setRootFolderPath(rootFolders[0].path);
        }
        if (qualityProfiles.length > 0 && !qualityProfileId) {
          setQualityProfileId(qualityProfiles[0].id.toString());
        }
        
        // Auto-save settings after successful test
        if (rootFolders.length > 0 || qualityProfiles.length > 0) {
          await onUpdate({
            serverUrl: serverUrl.trim(),
            apiKey: apiKey.trim(),
            rootFolderPath: rootFolders.length > 0 ? rootFolders[0].path : rootFolderPath.trim(),
            qualityProfileId: qualityProfiles.length > 0 ? qualityProfiles[0].id : (parseInt(qualityProfileId, 10) || 1),
          });
        }
      } else {
        setErrorMessage('Connection failed. Check URL and API key.');
      }
    } catch (error) {
      console.error('[Settings] Radarr test error:', error);
      setTestResult(false);
      setErrorMessage('Network error. Server may not be reachable.');
    } finally {
      setIsTesting(false);
    }
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      if (serverUrl.trim() && apiKey.trim()) {
        let normalizedUrl = serverUrl.trim();
        if (!normalizedUrl.startsWith('http://') && !normalizedUrl.startsWith('https://')) {
          normalizedUrl = 'http://' + normalizedUrl;
        }
        let finalRootFolderPath = rootFolderPath.trim();
        try {
          const service = new RadarrService(normalizedUrl, apiKey.trim());
          const rootFolders = await service.getRootFolders();
          if (rootFolders.length > 0) {
            finalRootFolderPath = rootFolders[0].path;
            setRootFolderPath(finalRootFolderPath);
          }
        } catch (err) {
          console.warn('[Radarr] Could not fetch root folders on save:', err);
        }
        await onUpdate({
          serverUrl: normalizedUrl,
          apiKey: apiKey.trim(),
          rootFolderPath: finalRootFolderPath,
          qualityProfileId: parseInt(qualityProfileId, 10) || 1,
        });
      } else {
        await onUpdate(null);
      }
    } catch (error) {
      console.error('Failed to save Radarr settings:', error);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <View style={styles.sectionForm}>
      <Text style={styles.sectionDescription}>
        Connect to Radarr to request movies for download
      </Text>
      <FocusableInput
        label="Server URL"
        value={serverUrl}
        onChangeText={setServerUrl}
        placeholder="http://localhost:7878"
        autoCapitalize="none"
        autoCorrect={false}
      />
      <FocusableInput
        label="API Key"
        value={apiKey}
        onChangeText={setApiKey}
        placeholder="Enter your Radarr API key"
        autoCapitalize="none"
        autoCorrect={false}
        secureTextEntry
      />
      <FocusableInput
        label="Root Folder Path"
        value={rootFolderPath}
        onChangeText={setRootFolderPath}
        placeholder="/movies"
        autoCapitalize="none"
        autoCorrect={false}
      />
      {/* Quality Profile ID is now handled automatically and not shown to the user */}
      {errorMessage !== '' && (
        <Text style={styles.testFailure}>
          {errorMessage}
        </Text>
      )}
      {testResult !== null && (
        <Text
          style={[
            styles.testResult,
            testResult ? styles.testSuccess : styles.testFailure,
          ]}>
          {testResult ? 'Connection successful!' : 'Connection failed'}
        </Text>
      )}
      <View style={styles.buttonRow}>
        <FocusableButton
          title="Test Connection"
          onPress={handleTest}
          loading={isTesting}
          variant="secondary"
          size="medium"
        />
        <FocusableButton
          title="Save"
          onPress={handleSave}
          loading={isSaving}
          size="medium"
        />
      </View>
    </View>
  );
}

// TMDB Settings Section
interface TMDBSettingsProps {
  settings: { apiKey: string } | null;
  onUpdate: (settings: { apiKey: string } | null) => Promise<void>;
}

function TMDBSettings({ settings, onUpdate }: TMDBSettingsProps) {
  const [apiKey, setApiKey] = useState(settings?.apiKey ?? '');
  const [isSaving, setIsSaving] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [status, setStatus] = useState<{
    text: string;
    tone: 'ok' | 'error' | 'info';
  } | null>(null);

  useEffect(() => {
    setApiKey(settings?.apiKey ?? '');
  }, [settings?.apiKey]);

  const handleSave = async () => {
    const trimmed = apiKey.trim();

    if (!trimmed) {
      try {
        await onUpdate(null);
        setStatus({ text: 'TMDB key removed.', tone: 'info' });
      } catch (err) {
        setStatus({
          text: `Could not save: ${err instanceof Error ? err.message : 'unknown error'}`,
          tone: 'error',
        });
      }
      return;
    }

    setIsSaving(true);
    setStatus(null);
    try {
      await onUpdate({ apiKey: trimmed });
    } catch (err) {
      setIsSaving(false);
      setStatus({
        text: `Could not save the key: ${err instanceof Error ? err.message : 'unknown error'}`,
        tone: 'error',
      });
      return;
    }

    // Persisted first so the key is not lost if verification cannot reach
    // TMDB (offline, captive portal, rate limit).
    setIsSaving(false);
    setIsVerifying(true);
    try {
      await new TMDBService(trimmed).validateApiKey();
      setStatus({ text: 'Saved. TMDB accepted the key.', tone: 'ok' });
    } catch (err) {
      setStatus({
        text: `Saved, but TMDB verification failed: ${err instanceof Error ? err.message : 'unknown error'}`,
        tone: 'error',
      });
    } finally {
      setIsVerifying(false);
    }
  };

  const handleGetKey = () => {
    Linking.openURL('https://www.themoviedb.org/settings/api').catch(() => {
      Alert.alert('TMDB', 'Open themoviedb.org/settings/api to create an API key.');
    });
  };

  const isConnected = !!settings?.apiKey;

  return (
    <View style={styles.sectionForm}>
      <View style={styles.sectionHeader}>
        <Icon name="film-outline" size={24} color="rgba(10, 132, 255, 0.95)" />
        <Text style={styles.sectionTitle}>TMDB</Text>
      </View>
      <Text style={styles.sectionDescription}>
        TMDB powers search, trending rows and Genius Browse. The app no longer
        ships a shared key, so each install needs its own free API key.
      </Text>

      <FocusableInput
        label="TMDB API Key (v3)"
        value={apiKey}
        onChangeText={setApiKey}
        placeholder="32-character API key"
        autoCapitalize="none"
        autoCorrect={false}
      />

      <View style={localStyles.buttonRow}>
        <FocusableButton
          title="Verify & Save"
          onPress={handleSave}
          loading={isSaving || isVerifying}
          disabled={isSaving || isVerifying}
          variant="primary"
          size="medium"
          icon="checkmark-circle-outline"
        />
        <FocusableButton
          title="Get a Free Key"
          onPress={handleGetKey}
          variant="secondary"
          size="medium"
          icon="open-outline"
        />
      </View>

      {isConnected && (
        <Text style={{ color: 'rgba(48, 209, 88, 0.9)', marginBottom: 12, fontSize: 13 }}>
          A TMDB key is saved on this device.
        </Text>
      )}
      {status && (
        <Text
          style={{
            color:
              status.tone === 'ok'
                ? 'rgba(48, 209, 88, 0.95)'
                : status.tone === 'error'
                  ? 'rgba(255, 105, 97, 0.95)'
                  : 'rgba(255, 255, 255, 0.7)',
            fontSize: 13,
            lineHeight: 18,
            marginBottom: 16,
          }}>
          {status.text}
        </Text>
      )}
    </View>
  );
}

// Live TV / IPTV Settings Section
interface LiveTVSettingsProps {
  settings: {
    selectedCountries: string[];
  } | null;
  onUpdate: (settings: { selectedCountries: string[] } | null) => Promise<void>;
}

function LiveTVSettings({ settings, onUpdate }: LiveTVSettingsProps) {
  const [selectedCountries, setSelectedCountries] = useState<Set<string>>(
    new Set(settings?.selectedCountries || [])
  );
  const [searchQuery, setSearchQuery] = useState('');

  const toggleCountry = async (code: string) => {
    const newSelected = new Set(selectedCountries);
    if (newSelected.has(code)) {
      newSelected.delete(code);
    } else {
      newSelected.add(code);
    }
    setSelectedCountries(newSelected);
    
    // Auto-save when country selection changes
    try {
      const countries = Array.from(newSelected);
      console.log(`[Settings] Auto-saving ${countries.length} IPTV countries: ${countries.join(', ')}`);
      
      if (countries.length > 0) {
        await onUpdate({ selectedCountries: countries });
      } else {
        await onUpdate(null);
      }
    } catch (error) {
      console.error('Failed to auto-save IPTV settings:', error);
    }
  };

  const filteredRegions = IPTV_REGIONS.map(region => ({
    ...region,
    countries: region.countries.filter(country =>
      !searchQuery ||
      country.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      country.code.toLowerCase().includes(searchQuery.toLowerCase())
    ),
  })).filter(region => region.countries.length > 0);

  const selectAllInRegion = async (regionName: string) => {
    const region = IPTV_REGIONS.find(r => r.name === regionName);
    if (region) {
      const newSelected = new Set(selectedCountries);
      region.countries.forEach(c => newSelected.add(c.code));
      setSelectedCountries(newSelected);
      
      // Auto-save when region is selected
      try {
        const countries = Array.from(newSelected);
        console.log(`[Settings] Auto-saving ${countries.length} IPTV countries after selecting region ${regionName}`);
        await onUpdate({ selectedCountries: countries });
      } catch (error) {
        console.error('Failed to auto-save IPTV settings:', error);
      }
    }
  };

  const clearAllInRegion = async (regionName: string) => {
    const region = IPTV_REGIONS.find(r => r.name === regionName);
    if (region) {
      const newSelected = new Set(selectedCountries);
      region.countries.forEach(c => newSelected.delete(c.code));
      setSelectedCountries(newSelected);
      
      // Auto-save when region is cleared
      try {
        const countries = Array.from(newSelected);
        console.log(`[Settings] Auto-saving ${countries.length} IPTV countries after clearing region ${regionName}`);
        
        if (countries.length > 0) {
          await onUpdate({ selectedCountries: countries });
        } else {
          await onUpdate(null);
        }
      } catch (error) {
        console.error('Failed to auto-save IPTV settings:', error);
      }
    }
  };

  return (
    <View style={styles.sectionForm}>
      <Text style={styles.sectionDescription}>
        Select countries to add IPTV channels to Jellyfin. 
        Channels and EPG data will be managed via Jellyfin Live TV.
      </Text>
      
      <Text style={styles.selectedCount}>
        {selectedCountries.size} {selectedCountries.size === 1 ? 'country' : 'countries'} selected
      </Text>

      <FocusableInput
        label="Search Countries"
        value={searchQuery}
        onChangeText={setSearchQuery}
        placeholder="Type to filter countries..."
        autoCapitalize="none"
        autoCorrect={false}
      />

      <View style={styles.countryListContainer}>
        {filteredRegions.map(region => (
          <View key={region.name} style={styles.regionContainer}>
            <View style={styles.regionHeader}>
              <Text style={styles.regionTitle}>{region.name}</Text>
              <View style={styles.regionButtons}>
                <TouchableOpacity
                  onPress={() => selectAllInRegion(region.name)}
                  style={styles.regionButton}>
                  <Text style={styles.regionButtonText}>Select All</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => clearAllInRegion(region.name)}
                  style={styles.regionButton}>
                  <Text style={styles.regionButtonText}>Clear</Text>
                </TouchableOpacity>
              </View>
            </View>
            <View style={styles.countriesGrid}>
              {region.countries.map((country: IPTVCountry) => {
                const isSelected = selectedCountries.has(country.code);
                return (
                  <TouchableOpacity
                    key={country.code}
                    style={[
                      styles.countryItem,
                      isSelected && styles.countryItemSelected,
                    ]}
                    onPress={() => toggleCountry(country.code)}>
                    <Text style={styles.countryFlag}>{country.flag}</Text>
                    <Text
                      style={[
                        styles.countryName,
                        isSelected && styles.countryNameSelected,
                      ]}
                      numberOfLines={1}>
                      {country.name}
                    </Text>
                    {isSelected && (
                      <Icon name="checkmark-circle" size={20} color="#30d158" />
                    )}
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        ))}
      </View>

      <View style={styles.autoSaveInfo}>
        <Icon name="checkmark-circle" size={20} color="#30d158" style={styles.autoSaveIcon} />
        <Text style={styles.autoSaveText}>
          Changes are saved automatically
        </Text>
      </View>
    </View>
  );
}

// Local Files Settings Section
interface LocalFilesSettingsProps {
  settings: {
    directories: string[];
  } | null;
  onUpdate: (settings: { directories: string[] } | null) => Promise<void>;
}

function LocalFilesSettings({ settings, onUpdate }: LocalFilesSettingsProps) {
  const [directories, setDirectories] = useState<string[]>(settings?.directories || []);
  const [isScanning, setIsScanning] = useState(false);
  const [isPicking, setIsPicking] = useState(false);
  const [scanResult, setScanResult] = useState<string | null>(null);
  const [scannedCount, setScannedCount] = useState<number | null>(null);

  const isSupported = LocalMediaService.isPlatformSupported();

  const handleAddDocumentsDir = () => {
    const docsDir = LocalMediaService.getDocumentsDirectory();
    if (!directories.includes(docsDir)) {
      const updated = [...directories, docsDir];
      setDirectories(updated);
      autoSave({ directories: updated });
    }
  };

  const handlePickDirectory = async () => {
    if (isPicking) return;
    setIsPicking(true);

    try {
      const dirUri = await LocalMediaService.pickDirectory();
      if (dirUri && !directories.includes(dirUri)) {
        const updated = [...directories, dirUri];
        setDirectories(updated);
        autoSave({ directories: updated });
      }
    } catch (err) {
      console.error('[LocalFiles] Error picking directory:', err);
      Alert.alert('Error', 'Failed to pick directory. Please try again.');
    } finally {
      setIsPicking(false);
    }
  };

  const handleRemoveDirectory = (index: number) => {
    const dir = directories[index];
    Alert.alert(
      'Remove Directory',
      `Remove "${dir}" from local files?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: () => {
            const updated = directories.filter((_, i) => i !== index);
            setDirectories(updated);
            autoSave(updated.length > 0 ? { directories: updated } : null);
          },
        },
      ],
    );
  };

  const handleScan = async () => {
    if (directories.length === 0) return;
    setIsScanning(true);
    setScanResult(null);
    setScannedCount(null);

    try {
      const service = new LocalMediaService(directories);
      const items = await service.scanAllDirectories();
      setScannedCount(items.length);
      if (items.length > 0) {
        setScanResult(`Found ${items.length} video file${items.length === 1 ? '' : 's'}`);
        // Log a sample of found files
        console.log(`[LocalFiles] Scan found ${items.length} videos:`);
        items.slice(0, 10).forEach(item => {
          console.log(`  - ${item.name} (${item.path})`);
        });
      } else {
        setScanResult('No video files found in selected directories');
      }
    } catch (err) {
      console.error('[LocalFiles] Scan error:', err);
      setScanResult('Scan failed. Check directory permissions.');
    } finally {
      setIsScanning(false);
    }
  };

  const autoSave = async (dirSettings: { directories: string[] } | null) => {
    try {
      await onUpdate(dirSettings);
    } catch (err) {
      console.error('[LocalFiles] Failed to save settings:', err);
    }
  };

  if (!isSupported) {
    return (
      <View style={styles.sectionForm}>
        <View style={styles.sectionHeader}>
          <Icon name="folder-open-outline" size={24} color="rgba(10, 132, 255, 0.95)" />
          <Text style={styles.sectionTitle}>Local Files</Text>
        </View>
        <Text style={styles.sectionDescription}>
          Local file browsing is only supported on iOS and iPadOS.
          On tvOS, media must be streamed from a Jellyfin server.
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.sectionForm}>
      <View style={styles.sectionHeader}>
        <Icon name="folder-open-outline" size={24} color="rgba(10, 132, 255, 0.95)" />
        <Text style={styles.sectionTitle}>Local Files</Text>
      </View>
      <Text style={styles.sectionDescription}>
        Browse and play video files stored locally on your device.
        Add directories to scan for media files.
      </Text>

      {/* Add Directory Buttons */}
      <View style={localStyles.buttonRow}>
        <FocusableButton
          title="Add Documents Folder"
          onPress={handleAddDocumentsDir}
          disabled={directories.includes(LocalMediaService.getDocumentsDirectory())}
          variant="secondary"
          size="medium"
          icon="document-outline"
        />
        <FocusableButton
          title="Pick Folder"
          onPress={handlePickDirectory}
          loading={isPicking}
          disabled={isPicking}
          variant="secondary"
          size="medium"
          icon="folder-outline"
        />
      </View>

      {/* Directory List */}
      {directories.length > 0 && (
        <View style={localStyles.directoriesContainer}>
          <Text style={localStyles.directoriesTitle}>
            {directories.length} {directories.length === 1 ? 'Directory' : 'Directories'}
          </Text>
          {directories.map((dir, index) => (
            <View key={index} style={localStyles.directoryItem}>
              <View style={localStyles.directoryInfo}>
                <Icon name="folder" size={20} color="rgba(10, 132, 255, 0.8)" />
                <Text style={localStyles.directoryPath} numberOfLines={2}>
                  {dir}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => handleRemoveDirectory(index)}
                style={localStyles.removeButton}>
                <Icon name="close-circle" size={22} color="rgba(255, 69, 58, 0.8)" />
              </TouchableOpacity>
            </View>
          ))}
        </View>
      )}

      {/* Scan Button */}
      {directories.length > 0 && (
        <View style={localStyles.scanSection}>
          <FocusableButton
            title={isScanning ? 'Scanning...' : 'Scan for Videos'}
            onPress={handleScan}
            loading={isScanning}
            disabled={isScanning}
            variant="primary"
            size="large"
            icon="search"
          />
        </View>
      )}

      {/* Scan Results */}
      {scanResult && (
        <View style={[
          localStyles.scanResultContainer,
          scannedCount && scannedCount > 0 ? localStyles.scanResultSuccess : localStyles.scanResultWarning,
        ]}>
          <Icon
            name={scannedCount && scannedCount > 0 ? 'checkmark-circle' : 'information-circle'}
            size={20}
            color={scannedCount && scannedCount > 0 ? '#30d158' : '#ff9500'}
          />
          <Text style={[
            localStyles.scanResultText,
            scannedCount && scannedCount > 0 ? localStyles.scanResultTextSuccess : null,
          ]}>
            {scanResult}
          </Text>
        </View>
      )}

      {/* Empty state */}
      {directories.length === 0 && (
        <View style={localStyles.emptyState}>
          <Icon name="folder-open-outline" size={48} color="rgba(255, 255, 255, 0.2)" />
          <Text style={localStyles.emptyStateText}>
            Add directories to start browsing local video files
          </Text>
          <Text style={localStyles.emptyStateHint}>
            Tip: Use the Files app to copy videos to the Mediora Documents folder,
            then add it above.
          </Text>
        </View>
      )}
    </View>
  );
}

const localStyles = StyleSheet.create({
  buttonRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 20,
  },
  directoriesContainer: {
    marginBottom: 20,
  },
  directoriesTitle: {
    color: 'rgba(255, 255, 255, 0.7)',
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 10,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  directoryItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  directoryInfo: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginRight: 10,
  },
  directoryPath: {
    color: 'rgba(255, 255, 255, 0.8)',
    fontSize: 13,
    fontWeight: '500',
    flex: 1,
  },
  removeButton: {
    padding: 4,
  },
  scanSection: {
    marginBottom: 16,
  },
  scanResultContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderRadius: 10,
    gap: 10,
  },
  scanResultSuccess: {
    backgroundColor: 'rgba(48, 209, 88, 0.1)',
  },
  scanResultWarning: {
    backgroundColor: 'rgba(255, 149, 0, 0.1)',
  },
  scanResultText: {
    color: 'rgba(255, 255, 255, 0.9)',
    fontSize: 14,
    fontWeight: '500',
    flex: 1,
  },
  scanResultTextSuccess: {
    color: '#30d158',
  },
  emptyState: {
    alignItems: 'center',
    paddingVertical: 32,
  },
  emptyStateText: {
    color: 'rgba(255, 255, 255, 0.5)',
    fontSize: 15,
    textAlign: 'center',
    marginTop: 16,
    fontWeight: '500',
  },
  emptyStateHint: {
    color: 'rgba(255, 255, 255, 0.3)',
    fontSize: 13,
    textAlign: 'center',
    marginTop: 8,
    fontStyle: 'italic',
  },
});

const styles = StyleSheet.create({
  wrapper: {
    flex: 1,
    backgroundColor: '#000',
  },
  container: {
    flex: 1,
    backgroundColor: '#000',
  },
  contentContainer: {
    paddingTop: 48,
  },
  // Mobile Back Button
  backButtonContainer: {
    position: 'absolute',
    left: 16,
    zIndex: 100,
  },
  backButtonGlass: {
    borderRadius: 12,
    overflow: 'hidden',
    shadowColor: 'rgba(139, 92, 246, 0.6)',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 1,
    shadowRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.15)',
  },
  backButton: {
    padding: 10,
    backgroundColor: 'transparent',
  },
  discoveryContainer: {
    marginBottom: 24,
  },
  discoveryText: {
    color: 'rgba(255, 255, 255, 0.6)',
    fontSize: 15,
    marginTop: 12,
    fontStyle: 'italic',
  },
  discoveryHint: {
    color: 'rgba(255, 255, 255, 0.4)',
    fontSize: 13,
    marginTop: 4,
    fontStyle: 'italic',
  },
  demoContainer: {
    marginBottom: 24,
  },
  demoHint: {
    color: 'rgba(255, 255, 255, 0.5)',
    fontSize: 13,
    marginTop: 8,
    fontStyle: 'italic',
  },
  discoveredServersContainer: {
    marginBottom: 24,
    padding: 16,
    backgroundColor: 'rgba(26, 26, 26, 0.6)',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(10, 132, 255, 0.3)',
  },
  discoveredServersTitle: {
    color: 'rgba(10, 132, 255, 0.95)',
    fontSize: 18,
    fontWeight: '600',
    marginBottom: 12,
  },
  serverItem: {
    marginBottom: 8,
  },
  serverItemContent: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
  },
  serverIcon: {
    marginRight: 12,
  },
  serverInfo: {
    flex: 1,
  },
  serverName: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 4,
  },
  serverAddress: {
    color: 'rgba(255, 255, 255, 0.6)',
    fontSize: 14,
  },
  orText: {
    color: 'rgba(255, 255, 255, 0.5)',
    fontSize: 15,
    textAlign: 'center',
    marginVertical: 16,
    fontWeight: '500',
  },
  tabsContainer: {
    flexDirection: 'row',
    paddingHorizontal: 48,
    paddingTop: 0,
    marginBottom: 24,
  },
  tab: {
    marginRight: 12,
  },
  tabMobile: {
    marginRight: 0,
    marginBottom: 8,
    minWidth: 80,
  },
  tabTitleContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  tabTitleText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
    letterSpacing: 0.3,
  },
  tabTitleTextMobile: {
    fontSize: 14,
  },
  tabCheckIcon: {
    marginLeft: 6,
  },
  tabText: {
    color: '#fff',
  },
  testResultContainer: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 18,
  },
  testResultIcon: {
    marginRight: 8,
    marginTop: 2,
  },
  sectionContent: {
    paddingHorizontal: 48,
    paddingBottom: 48,
  },
  sectionForm: {
    width: '100%',
    maxWidth: 600,
  },
  sectionDescription: {
    color: 'rgba(255, 255, 255, 0.7)',
    fontSize: 16,
    marginBottom: 24,
    lineHeight: 24,
    fontWeight: '500',
  },
  helperText: {
    color: 'rgba(255, 255, 255, 0.5)',
    fontSize: 15,
    marginBottom: 18,
    fontStyle: 'italic',
    fontWeight: '500',
  },
  buttonRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginTop: 16,
  },
  testResult: {
    fontSize: 15,
    marginBottom: 16,
    fontWeight: '600',
    letterSpacing: 0.2,
  },
  testSuccess: {
    color: 'rgba(48, 209, 88, 0.95)',
  },
  testFailure: {
    color: 'rgba(255, 69, 58, 0.95)',
  },
  connectedInfo: {
    marginBottom: 24,
    padding: 16,
    backgroundColor: 'rgba(26, 26, 26, 0.6)',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(48, 209, 88, 0.3)',
    shadowColor: 'rgba(48, 209, 88, 0.5)',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
  },
  connectedLabel: {
    color: 'rgba(48, 209, 88, 0.95)',
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 8,
    letterSpacing: 0.3,
  },
  connectedValue: {
    color: 'rgba(255, 255, 255, 0.9)',
    fontSize: 14,
    fontWeight: '500',
  },
  quickConnectTitle: {
    color: 'rgba(255, 255, 255, 0.95)',
    fontSize: 24,
    fontWeight: '700',
    textAlign: 'center',
    marginBottom: 16,
    letterSpacing: 0.5,
  },
  quickConnectCode: {
    color: '#fff',
    fontSize: 48,
    fontWeight: 'bold',
    textAlign: 'center',
    letterSpacing: 12,
    marginBottom: 20,
    fontFamily: 'monospace',
    textShadowColor: 'rgba(10, 132, 255, 0.5)',
    textShadowOffset: { width: 0, height: 4 },
    textShadowRadius: 12,
  },
  quickConnectInstructions: {
    color: 'rgba(255, 255, 255, 0.7)',
    fontSize: 15,
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: 28,
    fontWeight: '500',
  },
  spinner: {
    marginBottom: 20,
  },
  waitingText: {
    color: 'rgba(255, 255, 255, 0.6)',
    fontSize: 15,
    textAlign: 'center',
    marginBottom: 24,
    fontWeight: '500',
  },
  // Live TV / IPTV Settings styles
  selectedCount: {
    color: 'rgba(10, 132, 255, 0.95)',
    fontSize: 15,
    fontWeight: '600',
    marginBottom: 16,
  },
  countryListContainer: {
    marginTop: 16,
    marginBottom: 24,
  },
  regionContainer: {
    marginBottom: 24,
  },
  regionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.1)',
    flexWrap: 'wrap',
    gap: 8,
  },
  regionTitle: {
    color: 'rgba(255, 255, 255, 0.95)',
    fontSize: 16,
    fontWeight: '700',
  },
  regionButtons: {
    flexDirection: 'row',
    gap: 8,
  },
  regionButton: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
  },
  regionButtonText: {
    color: 'rgba(255, 255, 255, 0.7)',
    fontSize: 12,
    fontWeight: '500',
  },
  countriesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  countryItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderWidth: 2,
    borderColor: 'transparent',
    minWidth: 120,
    flexGrow: 1,
    flexBasis: '45%',
    maxWidth: '100%',
  },
  countryItemSelected: {
    backgroundColor: 'rgba(48, 209, 88, 0.15)',
    borderColor: 'rgba(48, 209, 88, 0.5)',
  },
  countryFlag: {
    fontSize: 18,
  },
  countryName: {
    color: 'rgba(255, 255, 255, 0.8)',
    fontSize: 13,
    fontWeight: '500',
    flex: 1,
  },
  countryNameSelected: {
    color: '#fff',
    fontWeight: '600',
  },
  autoSaveInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 16,
    marginBottom: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    backgroundColor: 'rgba(48, 209, 88, 0.1)',
    borderRadius: 8,
    gap: 6,
  },
  autoSaveIcon: {
    marginRight: 4,
  },
  autoSaveText: {
    color: 'rgba(255, 255, 255, 0.8)',
    fontSize: 13,
    fontWeight: '500',
  },
  // New styles for clear UI separation
  settingsSection: {
    marginBottom: 24,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
    gap: 8,
  },
  sectionTitle: {
    color: 'rgba(10, 132, 255, 0.95)',
    fontSize: 18,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  sectionDivider: {
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    marginVertical: 24,
  },
  loginMethodContainer: {
    marginBottom: 20,
  },
  loginMethodLabel: {
    color: 'rgba(255, 255, 255, 0.8)',
    fontSize: 15,
    fontWeight: '600',
    marginBottom: 10,
  },
  loginMethodButtons: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  loginMethodButton: {
    flex: 1,
    minWidth: 140,
  },
  loginMethodContent: {
    marginTop: 14,
  },
  loginMethodDescription: {
    color: 'rgba(255, 255, 255, 0.6)',
    fontSize: 14,
    marginBottom: 16,
    lineHeight: 20,
    fontStyle: 'italic',
  },
});
