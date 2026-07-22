import { SavedPatient, DailyCheckIn } from '../types';
import { db } from './db';

const DB_NAME = 'TCMPatientDatabase';
const DB_VERSION = 1;
const PATIENT_STORE = 'patients';
const CHECKIN_STORE = 'checkins';

export const openIDB = (): Promise<IDBDatabase> => {
  return new Promise((resolve, reject) => {
    if (!window.indexedDB) {
      reject(new Error('IndexedDB is not supported by this browser environment.'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event: IDBVersionChangeEvent) => {
      const dbInstance = (event.target as IDBOpenDBRequest).result;
      if (!dbInstance.objectStoreNames.contains(PATIENT_STORE)) {
        dbInstance.createObjectStore(PATIENT_STORE, { keyPath: 'id' });
      }
      if (!dbInstance.objectStoreNames.contains(CHECKIN_STORE)) {
        dbInstance.createObjectStore(CHECKIN_STORE, { keyPath: 'id' });
      }
    };

    request.onsuccess = () => {
      resolve(request.result);
    };

    request.onerror = () => {
      reject(request.error);
    };
  });
};

export const syncPatientsToIndexedDB = async (patients: SavedPatient[]): Promise<void> => {
  try {
    const idb = await openIDB();
    const tx = idb.transaction(PATIENT_STORE, 'readwrite');
    const store = tx.objectStore(PATIENT_STORE);
    
    for (const patient of patients) {
      store.put(patient);
    }

    return new Promise((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch (err) {
    console.warn('Failed to sync patients to IndexedDB:', err);
  }
};

export const getPatientsFromIndexedDB = async (): Promise<SavedPatient[]> => {
  try {
    const idb = await openIDB();
    const tx = idb.transaction(PATIENT_STORE, 'readonly');
    const store = tx.objectStore(PATIENT_STORE);
    const request = store.getAll();

    return new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result || []);
      request.onerror = () => reject(request.error);
    });
  } catch (err) {
    console.warn('Failed to fetch patients from IndexedDB:', err);
    return [];
  }
};

export const exportIndexedDBAsJSON = async (): Promise<{ count: number; filename: string }> => {
  // First, fetch the latest patient records from primary db service
  let patientsList: SavedPatient[] = [];
  try {
    patientsList = await db.patients.getAll();
    if (patientsList && patientsList.length > 0) {
      await syncPatientsToIndexedDB(patientsList);
    }
  } catch (e) {
    console.warn('db.patients.getAll error, attempting direct IndexedDB fetch', e);
  }

  // If db.patients.getAll returned empty, try fetching directly from IndexedDB
  if (!patientsList || patientsList.length === 0) {
    patientsList = await getPatientsFromIndexedDB();
  }

  // Fetch checkins as well if available
  let checkinsList: DailyCheckIn[] = [];
  try {
    checkinsList = await db.checkins.getAll();
  } catch (e) {}

  const now = new Date();
  const dateStr = now.toISOString().split('T')[0];

  const backupData = {
    exportVersion: '1.0',
    exportTimestamp: now.getTime(),
    exportDate: now.toISOString(),
    source: 'IndexedDB Local Patient Database Backup',
    totalPatients: patientsList.length,
    totalCheckIns: checkinsList.length,
    patients: patientsList,
    checkins: checkinsList
  };

  const jsonString = JSON.stringify(backupData, null, 2);
  const blob = new Blob([jsonString], { type: 'application/json;charset=utf-8;' });
  const url = URL.createObjectURL(blob);

  const filename = `tcm_patient_database_backup_${dateStr}.json`;
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', filename);
  link.style.visibility = 'hidden';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);

  return { count: patientsList.length, filename };
};

export const importIndexedDBFromJSON = async (jsonData: any): Promise<number> => {
  if (!jsonData || !Array.isArray(jsonData.patients)) {
    throw new Error('Invalid JSON structure: expected a "patients" array in the backup file.');
  }

  const patientsToImport: SavedPatient[] = jsonData.patients;
  let importedCount = 0;

  for (const patient of patientsToImport) {
    if (patient && patient.id) {
      await db.patients.add(patient);
      importedCount++;
    }
  }

  // Also sync to IndexedDB
  await syncPatientsToIndexedDB(patientsToImport);

  return importedCount;
};
