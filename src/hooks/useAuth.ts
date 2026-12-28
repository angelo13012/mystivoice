import { useState, useEffect } from "react";
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  onAuthStateChanged,
  signOut,
} from "firebase/auth";
import type { User } from "firebase/auth";
import { doc, setDoc, getDoc } from "firebase/firestore";
import { ref, uploadBytes, getDownloadURL, deleteObject } from "firebase/storage";
import { auth, db, storage } from "../firebase";

export function useAuth() {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [userData, setUserData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        const snap = await getDoc(doc(db, "users", user.uid));
        if (snap.exists()) {
          setUserData({ id: user.uid, ...snap.data() });
        }
      } else {
        setUserData(null);
      }
      setLoading(false);
    });
    return unsub;
  }, []);

  const signup = async (email: string, password: string, profile: any) => {
    const cred = await createUserWithEmailAndPassword(auth, email, password);
    const userDoc = {
      email,
      firstName: profile.firstName,
      age: profile.age,
      gender: profile.gender || "",
      bio: profile.bio || "",
      passions: profile.passions || [],
      occupation: profile.occupation || "",
      lookingFor: profile.lookingFor || "",
      photos: [],
      voiceUrl: "",
      isPremium: false,
      createdAt: Date.now(),
    };
    await setDoc(doc(db, "users", cred.user.uid), userDoc);
    setUserData({ id: cred.user.uid, ...userDoc });
    return cred.user;
  };

  const login = async (email: string, password: string) => {
    const cred = await signInWithEmailAndPassword(auth, email, password);
    const snap = await getDoc(doc(db, "users", cred.user.uid));
    if (snap.exists()) {
      setUserData({ id: cred.user.uid, ...snap.data() });
    }
    return cred.user;
  };

  const logout = async () => {
    await signOut(auth);
    setUserData(null);
  };

  const updateProfile = async (data: any) => {
    const current = auth.currentUser;
    if (!current) throw new Error("Non connecté");
    await setDoc(doc(db, "users", current.uid), data, { merge: true });
    setUserData((prev: any) => ({ ...prev, ...data }));
  };

  const uploadVoice = async (blob: Blob, seconds: number): Promise<{ voiceUrl: string; voiceDuration: number; voicePath: string }> => {
    const current = auth.currentUser;
    if (!current || !blob.size || !blob.type.startsWith("audio/") || seconds < 1 || seconds > 30) throw new Error("Présentation invalide");
    if (blob.size > 5 * 1024 * 1024) throw new Error("Présentation trop volumineuse");
    const extension = blob.type.includes("mp4") ? "m4a" : blob.type.includes("ogg") ? "ogg" : "webm";
    const voicePath = `users/${current.uid}/voice_intro.${extension}`;
    const storageRef = ref(storage, voicePath);
    await uploadBytes(storageRef, blob, { contentType: blob.type });
    const voiceUrl = await getDownloadURL(storageRef);
    return { voiceUrl, voiceDuration: seconds, voicePath };
  };

  const uploadPhoto = async (file: File, index: number): Promise<string> => {
    if (!firebaseUser) throw new Error("Non connecté");
    const storageRef = ref(storage, `users/${firebaseUser.uid}/photo_${index}`);
    await uploadBytes(storageRef, file);
    const url = await getDownloadURL(storageRef);
    const currentPhotos: string[] = [...(userData?.photos || [])];
    while (currentPhotos.length <= index) currentPhotos.push("");
    currentPhotos[index] = url;
    await updateProfile({ photos: currentPhotos });
    return url;
  };

  const deletePhoto = async (index: number): Promise<void> => {
    if (!firebaseUser) return;
    try {
      const storageRef = ref(storage, `users/${firebaseUser.uid}/photo_${index}`);
      await deleteObject(storageRef);
    } catch {}
    const currentPhotos: string[] = [...(userData?.photos || [])];
    currentPhotos[index] = "";
    await updateProfile({ photos: currentPhotos });
  };

  return { firebaseUser, userData, loading, signup, login, logout, updateProfile, uploadVoice, uploadPhoto, deletePhoto };
}