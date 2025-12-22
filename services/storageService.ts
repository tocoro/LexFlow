import { SavedSession, SessionType, RegisteredRule, RuleCategory } from '../types';

const STORAGE_KEY_META = 'lexflow_sessions_meta'; // Stores the list of sessions (metadata)
const STORAGE_KEY_OLD = 'lexflow_sessions'; // Legacy key for migration
const STORAGE_KEY_RULES = 'lexflow_rules'; // Stores registered rules

// Helper to migrate legacy monolithic storage to split storage
const migrateIfNeeded = () => {
  try {
    const oldRaw = localStorage.getItem(STORAGE_KEY_OLD);
    if (oldRaw) {
      const oldSessions: SavedSession[] = JSON.parse(oldRaw);
      const newMeta: SavedSession[] = [];
      
      oldSessions.forEach(session => {
        // Create metadata entry (without data)
        newMeta.push({
          id: session.id,
          type: session.type,
          title: session.title,
          updatedAt: session.updatedAt
        });
        // Save data to separate key
        try {
            if (session.data) {
                localStorage.setItem(`lexflow_session_${session.id}`, JSON.stringify(session.data));
            }
        } catch (e) {
            console.error(`Failed to migrate session data for ${session.id}`, e);
        }
      });
      
      localStorage.setItem(STORAGE_KEY_META, JSON.stringify(newMeta));
      localStorage.removeItem(STORAGE_KEY_OLD);
      console.log("Migrated sessions to split storage format.");
    }
  } catch (e) {
    console.error("Migration failed", e);
  }
};

export const getSessions = (): SavedSession[] => {
  migrateIfNeeded();
  try {
    const raw = localStorage.getItem(STORAGE_KEY_META);
    return raw ? JSON.parse(raw) : [];
  } catch (e) {
    console.error("Failed to load sessions list", e);
    return [];
  }
};

export const getSession = (id: string): SavedSession | undefined => {
  // First get metadata from the list
  const sessions = getSessions();
  const meta = sessions.find(s => s.id === id);
  
  if (!meta) return undefined;

  // Then try to load the heavy data payload
  try {
    const dataRaw = localStorage.getItem(`lexflow_session_${id}`);
    const data = dataRaw ? JSON.parse(dataRaw) : null;
    return { ...meta, data };
  } catch (e) {
    console.error(`Failed to load session data for ${id}`, e);
    // Return metadata even if data load fails, so app doesn't crash completely
    return { ...meta, data: null };
  }
};

export const saveSession = (id: string, type: SessionType, data: any, title?: string) => {
  const sessions = getSessions(); // This loads just the metadata list
  const existingIndex = sessions.findIndex(s => s.id === id);
  const now = Date.now();

  // Auto-generate title logic
  let displayTitle = title;
  
  // If no title provided, check if we can reuse existing or generate from content
  // We prioritize the existing title if the passed title is undefined.
  if (!displayTitle && existingIndex >= 0) {
      displayTitle = sessions[existingIndex].title;
  }
  
  // Check if the current title (either passed or existing) is a placeholder.
  // If so, attempt to generate a better title from the content.
  const isPlaceholder = !displayTitle || 
                        displayTitle === 'New Session' || 
                        displayTitle === '新しい相談' || 
                        displayTitle === '新しいプロジェクト' || 
                        displayTitle === '新しい相談事例';

  if (isPlaceholder) {
     if (data.messages && data.messages.length > 0) {
         const firstUserMsg = data.messages.find((m: any) => m.role === 'user');
         if (firstUserMsg && firstUserMsg.content) {
             const cleanContent = firstUserMsg.content.replace(/\s+/g, ' ').trim();
             displayTitle = cleanContent.substring(0, 30) + (cleanContent.length > 30 ? '...' : '');
         }
     } else if (data.structures && data.structures.length > 0) {
         // Look for first structure with text
         const firstStruct = data.structures.find((s: any) => s.rawText);
         if (firstStruct && firstStruct.rawText) {
             const cleanContent = firstStruct.rawText.replace(/\s+/g, ' ').trim();
             displayTitle = cleanContent.substring(0, 30) + (cleanContent.length > 30 ? '...' : '');
         }
     }
  }

  const finalTitle = displayTitle || '新しい相談事例';

  const newMeta: SavedSession = {
    id,
    type,
    title: finalTitle,
    updatedAt: now
    // data is NOT stored here
  };

  // Move to top (LRU) behavior: remove existing and unshift new
  if (existingIndex >= 0) {
    sessions.splice(existingIndex, 1);
  }
  sessions.unshift(newMeta);

  try {
    // 1. Save the heavy data payload individually
    try {
        localStorage.setItem(`lexflow_session_${id}`, JSON.stringify(data));
    } catch (dataError: any) {
        if (dataError.name === 'QuotaExceededError') {
             // If structure session has a huge image, try removing it from the structures array
             if (data.structures && Array.isArray(data.structures)) {
                 console.warn(`Session ${id} too large. Attempting to save without images.`);
                 const strippedStructures = data.structures.map((s: any) => {
                     const { comicImageUrl, ...rest } = s;
                     return rest;
                 });
                 const strippedData = { ...data, structures: strippedStructures };
                 localStorage.setItem(`lexflow_session_${id}`, JSON.stringify(strippedData));
             } else {
                 throw dataError; // Cannot recover
             }
        } else {
            throw dataError;
        }
    }

    // 2. Save the lightweight metadata list
    localStorage.setItem(STORAGE_KEY_META, JSON.stringify(sessions));
    
  } catch (e) {
    console.error("Failed to save session", e);
  }
};

export const updateSessionTitle = (id: string, newTitle: string) => {
  const sessions = getSessions();
  const index = sessions.findIndex(s => s.id === id);
  if (index >= 0) {
    sessions[index].title = newTitle;
    localStorage.setItem(STORAGE_KEY_META, JSON.stringify(sessions));
  }
};

export const deleteSession = (id: string) => {
  const sessions = getSessions().filter(s => s.id !== id);
  localStorage.setItem(STORAGE_KEY_META, JSON.stringify(sessions));
  localStorage.removeItem(`lexflow_session_${id}`);
};

export const createSessionId = () => {
  return Date.now().toString(36) + Math.random().toString(36).substr(2);
};

// ============ Rule Library Functions ============

export const getRules = (): RegisteredRule[] => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_RULES);
    return raw ? JSON.parse(raw) : [];
  } catch (e) {
    console.error("Failed to load rules", e);
    return [];
  }
};

export const getRule = (id: string): RegisteredRule | undefined => {
  const rules = getRules();
  return rules.find(r => r.id === id);
};

export const saveRule = (rule: Omit<RegisteredRule, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }): RegisteredRule => {
  const rules = getRules();
  const now = Date.now();

  if (rule.id) {
    // Update existing
    const index = rules.findIndex(r => r.id === rule.id);
    if (index >= 0) {
      const updated: RegisteredRule = {
        ...rules[index],
        ...rule,
        id: rule.id,
        updatedAt: now
      };
      rules[index] = updated;
      localStorage.setItem(STORAGE_KEY_RULES, JSON.stringify(rules));
      return updated;
    }
  }

  // Create new
  const newRule: RegisteredRule = {
    ...rule,
    id: createSessionId(),
    createdAt: now,
    updatedAt: now
  };
  rules.unshift(newRule);
  localStorage.setItem(STORAGE_KEY_RULES, JSON.stringify(rules));
  return newRule;
};

export const deleteRule = (id: string) => {
  const rules = getRules().filter(r => r.id !== id);
  localStorage.setItem(STORAGE_KEY_RULES, JSON.stringify(rules));
};

export const searchRules = (query: string): RegisteredRule[] => {
  const rules = getRules();
  const lowerQuery = query.toLowerCase();
  return rules.filter(r =>
    r.name.toLowerCase().includes(lowerQuery) ||
    r.organization.toLowerCase().includes(lowerQuery) ||
    r.content.toLowerCase().includes(lowerQuery) ||
    (r.tags && r.tags.some(t => t.toLowerCase().includes(lowerQuery)))
  );
};

export const getRulesByCategory = (category: RuleCategory): RegisteredRule[] => {
  return getRules().filter(r => r.category === category);
};