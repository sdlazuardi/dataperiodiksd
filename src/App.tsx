/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo } from 'react';
import { 
  auth, db, googleProvider, signInWithPopup, signOut, onAuthStateChanged,
  collection, addDoc, onSnapshot, query, orderBy, getDocFromServer, doc, updateDoc, deleteDoc
} from './firebase';
import { 
  User, LogOut, Plus, Download, Search, Trash2, Edit2, 
  ChevronRight, ChevronLeft, Save, X, Camera, Calendar,
  Mail, Phone, MapPin, Briefcase, Users, Heart, GraduationCap,
  CreditCard, Hash, Info, CheckCircle2, BarChart3, CameraIcon, RefreshCw,
  Upload, Link as LinkIcon
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { format, differenceInYears, parseISO } from 'date-fns';
import { jsPDF } from 'jspdf';
import html2canvas from 'html2canvas';
import confetti from 'canvas-confetti';
import { 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, 
  PieChart, Pie, Cell, Legend 
} from 'recharts';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// --- Types ---
interface StudentData {
  id?: string;
  nis: string;
  nisn: string;
  fullName: string;
  sibling: string;
  schoolEmail: string;
  nik: string;
  kkNumber: string;
  previousSchool: string;
  nickname: string;
  gender: 'Laki-laki' | 'Perempuan' | '';
  birthPlace: string;
  birthDate: string;
  religion: string;
  nationality: string;
  childOrder: string;
  siblingCount: string;
  fullAddress: string;
  motherName: string;
  motherJob: string;
  motherPhone: string;
  motherEmail: string;
  fatherName: string;
  fatherJob: string;
  fatherPhone: string;
  fatherEmail: string;
  photoUrl: string;
  studentType: 'Reguler' | 'Berkebutuhan Khusus' | '';
  isVerified: boolean;
  createdBy: string;
  createdAt: any;
}

const INITIAL_FORM_STATE: StudentData = {
  nis: '',
  nisn: '',
  fullName: '',
  sibling: '',
  schoolEmail: '',
  nik: '',
  kkNumber: '',
  previousSchool: '',
  nickname: '',
  gender: '',
  studentType: '',
  birthPlace: '',
  birthDate: '',
  religion: '',
  nationality: 'Indonesia',
  childOrder: '',
  siblingCount: '',
  fullAddress: '',
  motherName: '',
  motherJob: '',
  motherPhone: '',
  motherEmail: '',
  fatherName: '',
  fatherJob: '',
  fatherPhone: '',
  fatherEmail: '',
  photoUrl: '',
  isVerified: false,
  createdBy: '',
  createdAt: null,
};

export default function App() {
  const [user, setUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [students, setStudents] = useState<StudentData[]>([]);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [formData, setFormData] = useState<StudentData>(INITIAL_FORM_STATE);
  const [searchQuery, setSearchQuery] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showDashboard, setShowDashboard] = useState(false);
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [isGeneratingPDF, setIsGeneratingPDF] = useState<string | null>(null);
  const [editingStudentId, setEditingStudentId] = useState<string | null>(null);
  const [selectedStudentCard, setSelectedStudentCard] = useState<StudentData | null>(null);

  const isAdmin = user?.email === 'dini@lazuardi.sch.id';

  // --- Auth ---
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (u) => {
      if (u && u.email && !u.email.endsWith('@lazuardi.sch.id')) {
        setAuthError('Hanya email dengan domain @lazuardi.sch.id yang diizinkan.');
        signOut(auth);
        setUser(null);
      } else {
        setAuthError(null);
        setUser(u);
      }
      setLoading(false);
    });
    return () => unsubscribe();
  }, []);

  // --- Firestore Connection Test ---
  useEffect(() => {
    async function testConnection() {
      try {
        await getDocFromServer(doc(db, 'test', 'connection'));
      } catch (error) {
        if (error instanceof Error && error.message.includes('the client is offline')) {
          console.error("Firebase connection error. Please check configuration.");
        }
      }
    }
    testConnection();
  }, []);

  // --- Real-time Data ---
  useEffect(() => {
    if (!user) return;
    const q = query(collection(db, 'students'), orderBy('fullName', 'asc'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as StudentData));
      setStudents(data);
    }, (error) => {
      console.error("Firestore error:", error);
    });
    return () => unsubscribe();
  }, [user]);

  // --- Handlers ---
  const handleLogin = async () => {
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      console.error("Login error:", error);
    }
  };

  const handleLogout = async () => {
    try {
      await signOut(auth);
    } catch (error) {
      console.error("Logout error:", error);
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const calculateAge = (birthDate: string) => {
    if (!birthDate) return '-';
    try {
      const age = differenceInYears(new Date(), parseISO(birthDate));
      return `${age} Tahun`;
    } catch {
      return '-';
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 800000) { // ~800KB limit for Firestore
        alert("Ukuran file terlalu besar. Maksimal 800KB.");
        return;
      }
      const reader = new FileReader();
      reader.onloadend = () => {
        setFormData(prev => ({ ...prev, photoUrl: reader.result as string }));
      };
      reader.readAsDataURL(file);
    }
  };

  const handleToggleVerify = async (student: StudentData) => {
    if (!isAdmin) return;
    try {
      await updateDoc(doc(db, 'students', student.id!), {
        isVerified: !student.isVerified
      });
    } catch (error) {
      console.error("Verify error:", error);
    }
  };

  const statsData = useMemo(() => {
    const genderData = [
      { name: 'Laki-laki', value: students.filter(s => s.gender === 'Laki-laki').length },
      { name: 'Perempuan', value: students.filter(s => s.gender === 'Perempuan').length },
    ];

    const ageGroups: Record<string, number> = {};
    students.forEach(s => {
      const ageStr = calculateAge(s.birthDate).split(' ')[0];
      const age = parseInt(ageStr);
      if (!isNaN(age)) {
        const group = `${age} Thn`;
        ageGroups[group] = (ageGroups[group] || 0) + 1;
      }
    });

    const ageData = Object.entries(ageGroups).map(([name, value]) => ({ name, value })).sort((a, b) => a.name.localeCompare(b.name));

    return { genderData, ageData };
  }, [students]);

  const COLORS = ['#1c59c6', '#60a5fa', '#3b82f6', '#2563eb', '#1d4ed8'];

  const downloadStudentPDF = async (student: StudentData) => {
    const element = document.getElementById(`student-a4-profile-${student.id}`);
    if (!element) {
      alert("Elemen profil A4 tidak ditemukan.");
      return;
    }

    setIsGeneratingPDF(student.id || null);
    try {
      // Ensure element is visible for capture if it was hidden
      element.style.display = 'block';
      await new Promise(resolve => setTimeout(resolve, 500));

      const canvas = await html2canvas(element, {
        scale: 2,
        useCORS: true,
        allowTaint: true,
        backgroundColor: '#ffffff',
        logging: false,
        width: 794, // A4 width at 96 DPI
        height: 1123 // A4 height at 96 DPI
      });
      
      element.style.display = 'none';

      const imgData = canvas.toDataURL('image/png');
      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4'
      });
      
      const imgProps = pdf.getImageProperties(imgData);
      const pdfWidth = pdf.internal.pageSize.getWidth();
      const pdfHeight = (imgProps.height * pdfWidth) / imgProps.width;
      
      pdf.addImage(imgData, 'PNG', 0, 0, pdfWidth, pdfHeight);
      pdf.save(`Profil_Lengkap_${student.fullName.replace(/\s+/g, '_')}.pdf`);
    } catch (error) {
      console.error("PDF Error:", error);
      alert("Gagal mengunduh PDF. Pastikan koneksi stabil dan coba lagi.");
    } finally {
      setIsGeneratingPDF(null);
    }
  };

  const handleEdit = (student: StudentData) => {
    setFormData(student);
    setEditingStudentId(student.id || null);
    setIsFormOpen(true);
  };

  const handleDelete = async (id: string) => {
    if (!isAdmin) return;
    if (window.confirm("Apakah Anda yakin ingin menghapus data siswa ini?")) {
      try {
        await deleteDoc(doc(db, 'students', id));
      } catch (error) {
        console.error("Delete error:", error);
        alert("Gagal menghapus data.");
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !isAdmin) return;
    setIsSubmitting(true);

    try {
      if (editingStudentId) {
        const studentRef = doc(db, 'students', editingStudentId);
        await updateDoc(studentRef, {
          ...formData,
          updatedAt: new Date().toISOString(),
        });
        alert("Data berhasil diperbarui!");
      } else {
        const payload = {
          ...formData,
          createdBy: user.uid,
          createdAt: new Date().toISOString(),
        };
        await addDoc(collection(db, 'students'), payload);
        alert("Data berhasil disimpan!");
      }
      
      confetti({
        particleCount: 150,
        spread: 70,
        origin: { y: 0.6 },
        colors: ['#1c59c6', '#ffffff', '#60a5fa']
      });

      setFormData(INITIAL_FORM_STATE);
      setEditingStudentId(null);
      setIsFormOpen(false);
    } catch (error) {
      console.error("Submit error:", error);
      alert("Gagal menyimpan data. Periksa koneksi atau izin.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const downloadCSV = () => {
    if (students.length === 0) return;

    const headers = Object.keys(INITIAL_FORM_STATE).filter(k => k !== 'createdBy' && k !== 'createdAt').join(',');
    const rows = students.map(s => {
      return Object.keys(INITIAL_FORM_STATE)
        .filter(k => k !== 'createdBy' && k !== 'createdAt')
        .map(k => `"${(s as any)[k] || ''}"`)
        .join(',');
    });

    const csvContent = [headers, ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `data_siswa_lazuardi_${format(new Date(), 'yyyyMMdd')}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const filteredStudents = useMemo(() => {
    return students.filter(s => {
      const matchesSearch = 
        s.fullName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        s.nis.includes(searchQuery) ||
        s.nisn.includes(searchQuery);
      
      if (isAdmin) return matchesSearch;
      return matchesSearch && s.isVerified;
    });
  }, [students, searchQuery, isAdmin]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#1c59c6] flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-white"></div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-[#1c59c6] flex items-center justify-center p-4">
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-white rounded-3xl p-8 max-w-md w-full shadow-2xl text-center"
        >
          <div className="w-20 h-20 bg-[#1c59c6] rounded-2xl flex items-center justify-center mx-auto mb-6">
            <GraduationCap className="text-white w-10 h-10" />
          </div>
          <h1 className="text-3xl font-bold text-gray-900 mb-2">SD Lazuardi</h1>
          <p className="text-gray-600 mb-8 font-medium">Sistem Pendataan Periodik Siswa</p>
          
          {authError && (
            <div className="mb-6 p-4 bg-red-50 border border-red-100 rounded-xl text-red-600 text-sm font-medium">
              {authError}
            </div>
          )}

          <button 
            onClick={handleLogin}
            className="w-full bg-[#1c59c6] hover:bg-blue-700 text-white font-bold py-4 px-6 rounded-xl transition-all flex items-center justify-center gap-3 shadow-lg hover:shadow-xl active:scale-95"
          >
            <User className="w-5 h-5" />
            Masuk dengan Google
          </button>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#1c59c6] text-white font-sans selection:bg-blue-200 selection:text-blue-900">
      {/* --- Header --- */}
      <header className="bg-white/10 backdrop-blur-md sticky top-0 z-50 border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 h-20 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="bg-white p-2 rounded-lg">
              <GraduationCap className="text-[#1c59c6] w-6 h-6" />
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight leading-none">Data Periodik Siswa SD Lazuardi</h1>
              <p className="text-[10px] font-bold tracking-widest uppercase opacity-60 mt-1">CONFIDENTIAL</p>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <button 
              onClick={() => setShowDashboard(!showDashboard)}
              className={cn(
                "p-2 rounded-full transition-all",
                showDashboard ? "bg-white text-[#1c59c6]" : "hover:bg-white/10"
              )}
              title="Statistik"
            >
              <BarChart3 className="w-5 h-5" />
            </button>
            <div className="hidden md:flex items-center gap-2 bg-white/10 px-3 py-1.5 rounded-full border border-white/20">
              <img src={user.photoURL} alt={user.displayName} className="w-6 h-6 rounded-full" />
              <span className="text-sm font-medium">{user.displayName}</span>
            </div>
            <button 
              onClick={handleLogout}
              className="p-2 hover:bg-white/10 rounded-full transition-colors"
              title="Logout"
            >
              <LogOut className="w-5 h-5" />
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-8">
        {/* --- Dashboard --- */}
        <AnimatePresence>
          {showDashboard && (
            <motion.div 
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden mb-8"
            >
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="bg-white rounded-3xl p-6 shadow-xl text-gray-900">
                  <h3 className="font-bold mb-4 flex items-center gap-2">
                    <Users className="w-5 h-5 text-blue-600" />
                    Distribusi Jenis Kelamin
                  </h3>
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={statsData.genderData}
                          cx="50%"
                          cy="50%"
                          innerRadius={60}
                          outerRadius={80}
                          paddingAngle={5}
                          dataKey="value"
                        >
                          {statsData.genderData.map((entry, index) => (
                            <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                          ))}
                        </Pie>
                        <Tooltip />
                        <Legend />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                </div>
                <div className="bg-white rounded-3xl p-6 shadow-xl text-gray-900">
                  <h3 className="font-bold mb-4 flex items-center gap-2">
                    <Calendar className="w-5 h-5 text-blue-600" />
                    Sebaran Usia Siswa
                  </h3>
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={statsData.ageData}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} />
                        <XAxis dataKey="name" />
                        <YAxis />
                        <Tooltip />
                        <Bar dataKey="value" fill="#1c59c6" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* --- Actions Bar --- */}
        <div className="flex flex-col md:flex-row gap-4 mb-8 items-center justify-between">
          <div className="relative w-full md:w-96">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-white/50 w-5 h-5" />
            <input 
              type="text" 
              placeholder="Cari nama, NIS, atau NISN..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-white/10 border border-white/20 rounded-2xl py-3 pl-12 pr-4 focus:outline-none focus:ring-2 focus:ring-white/30 transition-all placeholder:text-white/40"
            />
          </div>
          
          <div className="flex items-center gap-3 w-full md:w-auto">
            {isAdmin && (
              <button 
                onClick={() => {
                  setFormData(INITIAL_FORM_STATE);
                  setEditingStudentId(null);
                  setIsFormOpen(true);
                }}
                className="flex-1 md:flex-none bg-white text-[#1c59c6] font-bold py-3 px-6 rounded-2xl flex items-center justify-center gap-2 hover:bg-blue-50 transition-all shadow-lg active:scale-95"
              >
                <Plus className="w-5 h-5" />
                Tambah Siswa
              </button>
            )}
            {isAdmin && (
              <button 
                onClick={downloadCSV}
                className="flex-1 md:flex-none bg-blue-500/30 hover:bg-blue-500/40 text-white font-bold py-3 px-6 rounded-2xl flex items-center justify-center gap-2 border border-white/20 transition-all active:scale-95"
              >
                <Download className="w-5 h-5" />
                Download CSV
              </button>
            )}
          </div>
        </div>

        {/* --- Student Grid --- */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          <AnimatePresence mode="popLayout">
            {filteredStudents.map((student) => (
              <motion.div 
                key={student.id}
                id={`student-card-${student.id}`}
                layout
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9 }}
                className="bg-white rounded-3xl p-6 shadow-xl text-gray-900 group relative overflow-hidden"
              >
                <div className="flex items-start gap-4 mb-4">
                  <div className="w-16 h-16 bg-blue-100 rounded-2xl flex-shrink-0 flex items-center justify-center overflow-hidden border-2 border-blue-50 relative">
                    {student.photoUrl ? (
                      <img src={student.photoUrl} alt={student.fullName} className="w-full h-full object-cover" />
                    ) : (
                      <User className="text-blue-400 w-8 h-8" />
                    )}
                    {student.isVerified && (
                      <div className="absolute bottom-0 right-0 bg-white rounded-full p-0.5 shadow-sm">
                        <CheckCircle2 className="w-4 h-4 text-green-500 fill-white" />
                      </div>
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="font-bold text-lg truncate leading-tight">{student.fullName}</h3>
                      {student.isVerified && <CheckCircle2 className="w-4 h-4 text-green-500 flex-shrink-0" />}
                    </div>
                    <div className="flex items-center gap-2 mb-1">
                      <p className="text-blue-600 text-sm font-medium">{student.nis} / {student.nisn}</p>
                      {student.studentType && (
                        <span className={cn(
                          "text-[10px] px-2 py-0.5 rounded-full font-bold uppercase tracking-wider",
                          student.studentType === 'Reguler' ? "bg-blue-100 text-blue-700" : "bg-purple-100 text-purple-700"
                        )}>
                          {student.studentType}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1 text-gray-500 text-xs">
                      <Calendar className="w-3 h-3" />
                      <span>{calculateAge(student.birthDate)}</span>
                    </div>
                  </div>
                </div>

                <div className="space-y-2 mb-6">
                  <div className="flex items-center gap-2 text-sm text-gray-600">
                    <MapPin className="w-4 h-4 text-gray-400" />
                    <span className="truncate">{student.fullAddress || 'Alamat tidak tersedia'}</span>
                  </div>
                  <div className="flex items-center gap-2 text-sm text-gray-600">
                    <Users className="w-4 h-4 text-gray-400" />
                    <span>Anak ke-{student.childOrder} dari {student.siblingCount} bersaudara</span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 mb-4">
                  <div className="bg-gray-50 p-2 rounded-xl">
                    <p className="text-[10px] text-gray-400 uppercase font-bold tracking-wider">Ayah</p>
                    <p className="text-xs font-medium truncate">{student.fatherName || '-'}</p>
                  </div>
                  <div className="bg-gray-50 p-2 rounded-xl">
                    <p className="text-[10px] text-gray-400 uppercase font-bold tracking-wider">Ibu</p>
                    <p className="text-xs font-medium truncate">{student.motherName || '-'}</p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button 
                    disabled={isGeneratingPDF === student.id}
                    onClick={() => downloadStudentPDF(student)}
                    className="py-2 bg-gray-100 hover:bg-gray-200 text-gray-600 rounded-xl text-[10px] font-bold transition-all flex items-center justify-center gap-1 disabled:opacity-50"
                  >
                    {isGeneratingPDF === student.id ? (
                      <RefreshCw className="w-3 h-3 animate-spin" />
                    ) : (
                      <Download className="w-3 h-3" />
                    )}
                    PDF Profil
                  </button>
                  <button 
                    onClick={() => setSelectedStudentCard(student)}
                    className="py-2 bg-blue-50 hover:bg-blue-100 text-blue-600 rounded-xl text-[10px] font-bold transition-all flex items-center justify-center gap-1"
                  >
                    <CreditCard className="w-3 h-3" />
                    Kartu Pelajar
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2 mt-2">
                  {isAdmin && (
                    <button 
                      onClick={() => handleEdit(student)}
                      className="py-2 bg-amber-50 hover:bg-amber-100 text-amber-600 rounded-xl text-[10px] font-bold transition-all flex items-center justify-center gap-1"
                    >
                      <Edit2 className="w-3 h-3" />
                      Edit Data
                    </button>
                  )}
                  {isAdmin && (
                    <button 
                      onClick={() => handleDelete(student.id!)}
                      className="py-2 bg-red-50 hover:bg-red-100 text-red-600 rounded-xl text-[10px] font-bold transition-all flex items-center justify-center gap-1"
                    >
                      <Trash2 className="w-3 h-3" />
                      Hapus
                    </button>
                  )}
                </div>

                {/* --- Hidden A4 Profile Template for PDF --- */}
                <div 
                  id={`student-a4-profile-${student.id}`}
                  style={{ display: 'none', width: '794px', padding: '40px', backgroundColor: 'white', color: 'black', fontFamily: 'Inter, sans-serif' }}
                >
                  <div style={{ borderBottom: '4px solid #1c59c6', paddingBottom: '20px', marginBottom: '30px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                      <h1 style={{ fontSize: '28px', fontWeight: '900', color: '#1c59c6', margin: 0, textTransform: 'uppercase' }}>Profil Data Siswa</h1>
                      <p style={{ fontSize: '14px', color: '#666', margin: '5px 0 0 0' }}>SD Lazuardi - Sistem Informasi Pendidikan</p>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <p style={{ fontSize: '12px', fontWeight: 'bold', margin: 0 }}>Tanggal Cetak: {format(new Date(), 'dd MMMM yyyy')}</p>
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: '30px', marginBottom: '40px' }}>
                    <div style={{ width: '180px', height: '240px', border: '2px solid #eee', borderRadius: '15px', overflow: 'hidden', flexShrink: 0 }}>
                      {student.photoUrl ? (
                        <img src={student.photoUrl} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                      ) : (
                        <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: '#f9fafb' }}>
                          <User style={{ width: '60px', height: '60px', color: '#ccc' }} />
                        </div>
                      )}
                    </div>
                    <div style={{ flex: 1 }}>
                      <h2 style={{ fontSize: '24px', fontWeight: '800', marginBottom: '15px', borderBottom: '1px solid #eee', paddingBottom: '10px' }}>{student.fullName}</h2>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '15px' }}>
                        <div>
                          <p style={{ fontSize: '10px', color: '#999', textTransform: 'uppercase', fontWeight: 'bold', marginBottom: '2px' }}>NIS / NISN</p>
                          <p style={{ fontSize: '14px', fontWeight: '600' }}>{student.nis} / {student.nisn}</p>
                        </div>
                        <div>
                          <p style={{ fontSize: '10px', color: '#999', textTransform: 'uppercase', fontWeight: 'bold', marginBottom: '2px' }}>Tipe Siswa</p>
                          <p style={{ fontSize: '14px', fontWeight: '600' }}>{student.studentType}</p>
                        </div>
                        <div>
                          <p style={{ fontSize: '10px', color: '#999', textTransform: 'uppercase', fontWeight: 'bold', marginBottom: '2px' }}>Tempat, Tanggal Lahir</p>
                          <p style={{ fontSize: '14px', fontWeight: '600' }}>{student.birthPlace}, {student.birthDate}</p>
                        </div>
                        <div>
                          <p style={{ fontSize: '10px', color: '#999', textTransform: 'uppercase', fontWeight: 'bold', marginBottom: '2px' }}>Jenis Kelamin</p>
                          <p style={{ fontSize: '14px', fontWeight: '600' }}>{student.gender}</p>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '40px' }}>
                    <section>
                      <h3 style={{ fontSize: '16px', fontWeight: '800', color: '#1c59c6', borderBottom: '2px solid #1c59c6', paddingBottom: '5px', marginBottom: '15px', textTransform: 'uppercase' }}>Data Pribadi</h3>
                      <div style={{ spaceY: '10px' }}>
                        {[
                          { label: 'Nama Panggilan', value: student.nickname },
                          { label: 'NIK', value: student.nik },
                          { label: 'No. KK', value: student.kkNumber },
                          { label: 'Agama', value: student.religion },
                          { label: 'Kewarganegaraan', value: student.nationality },
                          { label: 'Anak Ke', value: student.childOrder },
                          { label: 'Jumlah Saudara', value: student.siblingCount },
                          { label: 'Saudara di Sekolah', value: student.sibling },
                          { label: 'Email Sekolah', value: student.schoolEmail },
                          { label: 'Sekolah Asal', value: student.previousSchool },
                        ].map((item, idx) => (
                          <div key={idx} style={{ marginBottom: '10px', display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #f3f4f6', paddingBottom: '3px' }}>
                            <span style={{ fontSize: '12px', color: '#666' }}>{item.label}</span>
                            <span style={{ fontSize: '12px', fontWeight: '600' }}>{item.value || '-'}</span>
                          </div>
                        ))}
                      </div>
                    </section>

                    <section>
                      <h3 style={{ fontSize: '16px', fontWeight: '800', color: '#1c59c6', borderBottom: '2px solid #1c59c6', paddingBottom: '5px', marginBottom: '15px', textTransform: 'uppercase' }}>Data Orang Tua</h3>
                      <div style={{ marginBottom: '20px' }}>
                        <p style={{ fontSize: '12px', fontWeight: 'bold', color: '#333', marginBottom: '8px', backgroundColor: '#f3f4f6', padding: '4px 8px', borderRadius: '4px' }}>AYAH</p>
                        {[
                          { label: 'Nama', value: student.fatherName },
                          { label: 'Pekerjaan', value: student.fatherJob },
                          { label: 'No. HP', value: student.fatherPhone },
                          { label: 'Email', value: student.fatherEmail },
                        ].map((item, idx) => (
                          <div key={idx} style={{ marginBottom: '5px', display: 'flex', justifyContent: 'space-between' }}>
                            <span style={{ fontSize: '11px', color: '#666' }}>{item.label}</span>
                            <span style={{ fontSize: '11px', fontWeight: '600' }}>{item.value || '-'}</span>
                          </div>
                        ))}
                      </div>
                      <div>
                        <p style={{ fontSize: '12px', fontWeight: 'bold', color: '#333', marginBottom: '8px', backgroundColor: '#f3f4f6', padding: '4px 8px', borderRadius: '4px' }}>IBU</p>
                        {[
                          { label: 'Nama', value: student.motherName },
                          { label: 'Pekerjaan', value: student.motherJob },
                          { label: 'No. HP', value: student.motherPhone },
                          { label: 'Email', value: student.motherEmail },
                        ].map((item, idx) => (
                          <div key={idx} style={{ marginBottom: '5px', display: 'flex', justifyContent: 'space-between' }}>
                            <span style={{ fontSize: '11px', color: '#666' }}>{item.label}</span>
                            <span style={{ fontSize: '11px', fontWeight: '600' }}>{item.value || '-'}</span>
                          </div>
                        ))}
                      </div>
                    </section>
                  </div>

                  <div style={{ marginTop: '30px' }}>
                    <h3 style={{ fontSize: '16px', fontWeight: '800', color: '#1c59c6', borderBottom: '2px solid #1c59c6', paddingBottom: '5px', marginBottom: '10px', textTransform: 'uppercase' }}>Alamat Lengkap</h3>
                    <p style={{ fontSize: '13px', lineHeight: '1.6', color: '#333', padding: '15px', backgroundColor: '#f9fafb', borderRadius: '10px', border: '1px solid #eee' }}>
                      {student.fullAddress || 'Alamat belum diisi.'}
                    </p>
                  </div>

                  <div style={{ marginTop: '60px', display: 'flex', justifyContent: 'flex-end' }}>
                    <div style={{ textAlign: 'center', width: '200px' }}>
                      <p style={{ fontSize: '12px', marginBottom: '60px' }}>Petugas Administrasi,</p>
                      <div style={{ borderBottom: '1px solid #000', width: '100%' }}></div>
                      <p style={{ fontSize: '10px', marginTop: '5px' }}>Sistem Informasi SD Lazuardi</p>
                    </div>
                  </div>
                </div>
                
                {isAdmin && (
                  <button 
                    onClick={() => handleToggleVerify(student)}
                    className={cn(
                      "w-full mt-2 py-1.5 rounded-xl text-[10px] font-bold transition-all flex items-center justify-center gap-1",
                      student.isVerified ? "bg-green-50 text-green-600" : "bg-orange-50 text-orange-600"
                    )}
                  >
                    <CheckCircle2 className="w-3 h-3" />
                    {student.isVerified ? "Batalkan Verifikasi" : "Verifikasi Sekarang"}
                  </button>
                )}
              </motion.div>
            ))}
          </AnimatePresence>
        </div>

        {filteredStudents.length === 0 && (
          <div className="text-center py-20">
            <div className="bg-white/10 w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-4 border border-white/10">
              <Search className="text-white/30 w-10 h-10" />
            </div>
            <p className="text-white/60 font-medium">Tidak ada data siswa ditemukan</p>
          </div>
        )}
      </main>

      {/* --- Form Modal --- */}
      <AnimatePresence>
        {isFormOpen && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsFormOpen(false)}
              className="absolute inset-0 bg-black/60 backdrop-blur-sm"
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className="bg-white text-gray-900 w-full max-w-4xl max-h-[90vh] rounded-[2.5rem] shadow-2xl overflow-hidden relative flex flex-col"
            >
              <div className="p-6 border-b border-gray-100 flex items-center justify-between bg-gray-50/50">
                <div className="flex items-center gap-3">
                  <div className="bg-[#1c59c6] p-2 rounded-xl">
                    <Plus className="text-white w-5 h-5" />
                  </div>
                  <h2 className="text-xl font-bold">
                    {editingStudentId ? 'Edit Data Periodik Siswa' : 'Input Data Periodik Siswa'}
                  </h2>
                </div>
                <button 
                  onClick={() => setIsFormOpen(false)}
                  className="p-2 hover:bg-gray-200 rounded-full transition-colors"
                >
                  <X className="w-6 h-6" />
                </button>
              </div>

              <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-8">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                  {/* --- Identitas Siswa --- */}
                  <div className="space-y-6">
                    <h3 className="text-sm font-bold text-blue-600 uppercase tracking-widest flex items-center gap-2">
                      <Info className="w-4 h-4" />
                      Identitas Siswa
                    </h3>
                    
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <label className="text-xs font-bold text-gray-500 uppercase">NIS</label>
                        <input required name="nis" value={formData.nis} onChange={handleInputChange} className="w-full bg-gray-100 border-none rounded-xl py-3 px-4 focus:ring-2 focus:ring-blue-500 transition-all" />
                      </div>
                      <div className="space-y-1.5">
                        <label className="text-xs font-bold text-gray-500 uppercase">NISN</label>
                        <input required name="nisn" value={formData.nisn} onChange={handleInputChange} className="w-full bg-gray-100 border-none rounded-xl py-3 px-4 focus:ring-2 focus:ring-blue-500 transition-all" />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-gray-500 uppercase">Nama Lengkap</label>
                      <input required name="fullName" value={formData.fullName} onChange={handleInputChange} className="w-full bg-gray-100 border-none rounded-xl py-3 px-4 focus:ring-2 focus:ring-blue-500 transition-all" />
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-gray-500 uppercase">Nama Kecil</label>
                      <input name="nickname" value={formData.nickname} onChange={handleInputChange} className="w-full bg-gray-100 border-none rounded-xl py-3 px-4 focus:ring-2 focus:ring-blue-500 transition-all" />
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <label className="text-xs font-bold text-gray-500 uppercase">Jenis Kelamin</label>
                        <select name="gender" value={formData.gender} onChange={handleInputChange} className="w-full bg-gray-100 border-none rounded-xl py-3 px-4 focus:ring-2 focus:ring-blue-500 transition-all">
                          <option value="">Pilih</option>
                          <option value="Laki-laki">Laki-laki</option>
                          <option value="Perempuan">Perempuan</option>
                        </select>
                      </div>
                      <div className="space-y-1.5">
                        <label className="text-xs font-bold text-gray-500 uppercase">Kategori Siswa</label>
                        <select required name="studentType" value={formData.studentType} onChange={handleInputChange} className="w-full bg-gray-100 border-none rounded-xl py-3 px-4 focus:ring-2 focus:ring-blue-500 transition-all">
                          <option value="">Pilih</option>
                          <option value="Reguler">Reguler</option>
                          <option value="Berkebutuhan Khusus">Berkebutuhan Khusus</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <label className="text-xs font-bold text-gray-500 uppercase">Tempat Lahir</label>
                        <input name="birthPlace" value={formData.birthPlace} onChange={handleInputChange} className="w-full bg-gray-100 border-none rounded-xl py-3 px-4 focus:ring-2 focus:ring-blue-500 transition-all" />
                      </div>
                      <div className="space-y-1.5">
                        <label className="text-xs font-bold text-gray-500 uppercase">Tanggal Lahir</label>
                        <input required type="date" name="birthDate" value={formData.birthDate} onChange={handleInputChange} className="w-full bg-gray-100 border-none rounded-xl py-3 px-4 focus:ring-2 focus:ring-blue-500 transition-all" />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <label className="text-xs font-bold text-gray-500 uppercase">Agama</label>
                        <input name="religion" value={formData.religion} onChange={handleInputChange} className="w-full bg-gray-100 border-none rounded-xl py-3 px-4 focus:ring-2 focus:ring-blue-500 transition-all" />
                      </div>
                      <div className="space-y-1.5">
                        <label className="text-xs font-bold text-gray-500 uppercase">Kewarganegaraan</label>
                        <input name="nationality" value={formData.nationality} onChange={handleInputChange} className="w-full bg-gray-100 border-none rounded-xl py-3 px-4 focus:ring-2 focus:ring-blue-500 transition-all" />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <label className="text-xs font-bold text-gray-500 uppercase">NIK</label>
                        <input name="nik" value={formData.nik} onChange={handleInputChange} className="w-full bg-gray-100 border-none rounded-xl py-3 px-4 focus:ring-2 focus:ring-blue-500 transition-all" />
                      </div>
                      <div className="space-y-1.5">
                        <label className="text-xs font-bold text-gray-500 uppercase">No. KK</label>
                        <input name="kkNumber" value={formData.kkNumber} onChange={handleInputChange} className="w-full bg-gray-100 border-none rounded-xl py-3 px-4 focus:ring-2 focus:ring-blue-500 transition-all" />
                      </div>
                    </div>
                  </div>

                  {/* --- Detail & Keluarga --- */}
                  <div className="space-y-6">
                    <h3 className="text-sm font-bold text-blue-600 uppercase tracking-widest flex items-center gap-2">
                      <Users className="w-4 h-4" />
                      Keluarga & Kontak
                    </h3>

                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <label className="text-xs font-bold text-gray-500 uppercase">Anak Ke-</label>
                        <input type="number" name="childOrder" value={formData.childOrder} onChange={handleInputChange} className="w-full bg-gray-100 border-none rounded-xl py-3 px-4 focus:ring-2 focus:ring-blue-500 transition-all" />
                      </div>
                      <div className="space-y-1.5">
                        <label className="text-xs font-bold text-gray-500 uppercase">Jumlah Saudara</label>
                        <input type="number" name="siblingCount" value={formData.siblingCount} onChange={handleInputChange} className="w-full bg-gray-100 border-none rounded-xl py-3 px-4 focus:ring-2 focus:ring-blue-500 transition-all" />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-gray-500 uppercase">Sibling (Bersaudara di Sekolah)</label>
                      <input name="sibling" value={formData.sibling} onChange={handleInputChange} placeholder="Nama saudara jika ada..." className="w-full bg-gray-100 border-none rounded-xl py-3 px-4 focus:ring-2 focus:ring-blue-500 transition-all" />
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-gray-500 uppercase">Alamat Lengkap</label>
                      <textarea name="fullAddress" value={formData.fullAddress} onChange={handleInputChange} rows={3} className="w-full bg-gray-100 border-none rounded-xl py-3 px-4 focus:ring-2 focus:ring-blue-500 transition-all resize-none" />
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-gray-500 uppercase">Sekolah Asal</label>
                      <input name="previousSchool" value={formData.previousSchool} onChange={handleInputChange} className="w-full bg-gray-100 border-none rounded-xl py-3 px-4 focus:ring-2 focus:ring-blue-500 transition-all" />
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <label className="text-xs font-bold text-gray-500 uppercase">Nama Ayah</label>
                        <input name="fatherName" value={formData.fatherName} onChange={handleInputChange} className="w-full bg-gray-100 border-none rounded-xl py-3 px-4 focus:ring-2 focus:ring-blue-500 transition-all" />
                      </div>
                      <div className="space-y-1.5">
                        <label className="text-xs font-bold text-gray-500 uppercase">Pekerjaan Ayah</label>
                        <input name="fatherJob" value={formData.fatherJob} onChange={handleInputChange} className="w-full bg-gray-100 border-none rounded-xl py-3 px-4 focus:ring-2 focus:ring-blue-500 transition-all" />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <label className="text-xs font-bold text-gray-500 uppercase">No. Tlp Ayah</label>
                        <input name="fatherPhone" value={formData.fatherPhone} onChange={handleInputChange} className="w-full bg-gray-100 border-none rounded-xl py-3 px-4 focus:ring-2 focus:ring-blue-500 transition-all" />
                      </div>
                      <div className="space-y-1.5">
                        <label className="text-xs font-bold text-gray-500 uppercase">Email Ayah</label>
                        <input type="email" name="fatherEmail" value={formData.fatherEmail} onChange={handleInputChange} className="w-full bg-gray-100 border-none rounded-xl py-3 px-4 focus:ring-2 focus:ring-blue-500 transition-all" />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <label className="text-xs font-bold text-gray-500 uppercase">Nama Ibu</label>
                        <input name="motherName" value={formData.motherName} onChange={handleInputChange} className="w-full bg-gray-100 border-none rounded-xl py-3 px-4 focus:ring-2 focus:ring-blue-500 transition-all" />
                      </div>
                      <div className="space-y-1.5">
                        <label className="text-xs font-bold text-gray-500 uppercase">Pekerjaan Ibu</label>
                        <input name="motherJob" value={formData.motherJob} onChange={handleInputChange} className="w-full bg-gray-100 border-none rounded-xl py-3 px-4 focus:ring-2 focus:ring-blue-500 transition-all" />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <label className="text-xs font-bold text-gray-500 uppercase">No. Tlp Ibu</label>
                        <input name="motherPhone" value={formData.motherPhone} onChange={handleInputChange} className="w-full bg-gray-100 border-none rounded-xl py-3 px-4 focus:ring-2 focus:ring-blue-500 transition-all" />
                      </div>
                      <div className="space-y-1.5">
                        <label className="text-xs font-bold text-gray-500 uppercase">Email Ibu</label>
                        <input type="email" name="motherEmail" value={formData.motherEmail} onChange={handleInputChange} className="w-full bg-gray-100 border-none rounded-xl py-3 px-4 focus:ring-2 focus:ring-blue-500 transition-all" />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-gray-500 uppercase">Email Sekolah Siswa</label>
                      <input type="email" name="schoolEmail" value={formData.schoolEmail} onChange={handleInputChange} className="w-full bg-gray-100 border-none rounded-xl py-3 px-4 focus:ring-2 focus:ring-blue-500 transition-all" />
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-gray-500 uppercase">Foto Siswa</label>
                      <div className="flex flex-wrap gap-2">
                        <div className="relative group w-full">
                          <input 
                            name="photoUrl" 
                            value={formData.photoUrl} 
                            onChange={handleInputChange} 
                            placeholder="URL Foto atau hasil upload..." 
                            className="w-full bg-gray-100 border-none rounded-xl py-3 px-4 focus:ring-2 focus:ring-blue-500 transition-all pr-10" 
                          />
                          {formData.photoUrl && (
                            <button 
                              type="button"
                              onClick={() => setFormData(prev => ({ ...prev, photoUrl: '' }))}
                              className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-red-500"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                        <div className="grid grid-cols-2 gap-2 w-full">
                          <button 
                            type="button"
                            onClick={() => setIsCameraOpen(true)}
                            className="bg-blue-50 hover:bg-blue-100 text-blue-600 py-2 px-3 rounded-xl transition-all flex items-center justify-center gap-2 text-[10px] font-bold"
                          >
                            <CameraIcon className="w-4 h-4" />
                            Kamera
                          </button>
                          <label className="bg-emerald-50 hover:bg-emerald-100 text-emerald-600 py-2 px-3 rounded-xl transition-all flex items-center justify-center gap-2 text-[10px] font-bold cursor-pointer">
                            <Upload className="w-4 h-4" />
                            Upload
                            <input type="file" accept="image/*" className="hidden" onChange={handleFileUpload} />
                          </label>
                        </div>
                      </div>
                      {formData.photoUrl && (
                        <div className="mt-2 relative w-20 h-20 rounded-xl overflow-hidden border-2 border-blue-100">
                          <img src={formData.photoUrl} alt="Preview" className="w-full h-full object-cover" />
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                <div className="mt-12 flex items-center justify-end gap-4">
                  <button 
                    type="button"
                    onClick={() => setIsFormOpen(false)}
                    className="px-8 py-4 font-bold text-gray-500 hover:text-gray-700 transition-colors"
                  >
                    Batal
                  </button>
                  <button 
                    disabled={isSubmitting}
                    type="submit"
                    className="bg-[#1c59c6] hover:bg-blue-700 disabled:bg-gray-400 text-white font-bold py-4 px-12 rounded-2xl shadow-lg hover:shadow-xl transition-all flex items-center gap-2 active:scale-95"
                  >
                    {isSubmitting ? (
                      <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    ) : (
                      <Save className="w-5 h-5" />
                    )}
                    Simpan Data Siswa
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* --- Camera Modal --- */}
      <AnimatePresence>
        {isCameraOpen && (
          <div className="fixed inset-0 z-[110] flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsCameraOpen(false)}
              className="absolute inset-0 bg-black/80 backdrop-blur-md"
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              className="bg-white rounded-3xl p-6 max-w-lg w-full relative overflow-hidden"
            >
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-bold text-gray-900">Ambil Foto Siswa</h3>
                <button onClick={() => setIsCameraOpen(false)}><X className="w-6 h-6 text-gray-400" /></button>
              </div>
              
              <div className="aspect-square bg-black rounded-2xl overflow-hidden relative mb-6">
                <video 
                  id="camera-stream" 
                  autoPlay 
                  playsInline 
                  className="w-full h-full object-cover"
                  ref={(video) => {
                    if (video && isCameraOpen) {
                      navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' } })
                        .then(stream => { video.srcObject = stream; })
                        .catch(err => console.error("Camera error:", err));
                    }
                  }}
                />
              </div>

              <button 
                type="button"
                onClick={() => {
                  const video = document.getElementById('camera-stream') as HTMLVideoElement;
                  const canvas = document.createElement('canvas');
                  canvas.width = video.videoWidth;
                  canvas.height = video.videoHeight;
                  canvas.getContext('2d')?.drawImage(video, 0, 0);
                  const dataUrl = canvas.toDataURL('image/jpeg');
                  setFormData(prev => ({ ...prev, photoUrl: dataUrl }));
                  setIsCameraOpen(false);
                  // Stop camera
                  const stream = video.srcObject as MediaStream;
                  stream?.getTracks().forEach(track => track.stop());
                }}
                className="w-full bg-[#1c59c6] text-white font-bold py-4 rounded-2xl flex items-center justify-center gap-2"
              >
                <CameraIcon className="w-5 h-5" />
                Ambil Foto
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* --- Digital ID Card Modal --- */}
      <AnimatePresence>
        {selectedStudentCard && (
          <div className="fixed inset-0 z-[110] flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSelectedStudentCard(null)}
              className="absolute inset-0 bg-black/80 backdrop-blur-md"
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              className="relative"
            >
              <div 
                id="digital-id-card"
                className="w-[400px] h-[250px] bg-[#1c59c6] rounded-[2rem] p-6 text-white relative overflow-hidden shadow-2xl border-4 border-white/20"
              >
                {/* Background Pattern */}
                <div className="absolute top-0 right-0 w-32 h-32 bg-white/10 rounded-full -mr-16 -mt-16 blur-2xl" />
                <div className="absolute bottom-0 left-0 w-24 h-24 bg-blue-400/20 rounded-full -ml-12 -mb-12 blur-xl" />
                
                <div className="flex items-start justify-between mb-4">
                  <div className="flex items-center gap-2">
                    <div className="bg-white p-1.5 rounded-lg">
                      <GraduationCap className="text-[#1c59c6] w-4 h-4" />
                    </div>
                    <div>
                      <h4 className="text-xs font-black tracking-tighter uppercase">SD Lazuardi</h4>
                      <p className="text-[8px] font-bold opacity-70 uppercase tracking-widest">Student ID Card</p>
                    </div>
                  </div>
                  {selectedStudentCard.isVerified && <CheckCircle2 className="w-5 h-5 text-blue-200" />}
                </div>

                <div className="flex gap-4">
                  <div className="w-24 h-28 bg-white/20 rounded-xl overflow-hidden border-2 border-white/30 flex-shrink-0">
                    {selectedStudentCard.photoUrl ? (
                      <img src={selectedStudentCard.photoUrl} alt="" className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center"><User className="w-10 h-10 opacity-30" /></div>
                    )}
                  </div>
                  <div className="flex-1 py-1">
                    <h3 className="text-lg font-black leading-tight mb-1 uppercase tracking-tight">{selectedStudentCard.fullName}</h3>
                    <div className="space-y-1">
                      <div className="flex flex-col">
                        <span className="text-[8px] font-bold opacity-60 uppercase">NIS / NISN</span>
                        <span className="text-xs font-mono font-bold">{selectedStudentCard.nis} / {selectedStudentCard.nisn}</span>
                      </div>
                      <div className="flex flex-col">
                        <span className="text-[8px] font-bold opacity-60 uppercase">TTL</span>
                        <span className="text-[10px] font-bold">{selectedStudentCard.birthPlace}, {selectedStudentCard.birthDate}</span>
                      </div>
                    </div>
                  </div>
                </div>
                
                <div className="absolute bottom-4 right-6 text-right">
                   <p className="text-[8px] font-bold opacity-50">Authorized by</p>
                   <p className="text-[10px] font-black italic">SD Lazuardi Admin</p>
                </div>
              </div>

              <div className="mt-6 flex gap-3">
                <button 
                  onClick={async () => {
                    const element = document.getElementById('digital-id-card');
                    if (!element) return;
                    const canvas = await html2canvas(element, { scale: 3, backgroundColor: null });
                    const link = document.createElement('a');
                    link.download = `Kartu_Pelajar_${selectedStudentCard.fullName}.png`;
                    link.href = canvas.toDataURL('image/png');
                    link.click();
                  }}
                  className="flex-1 bg-white text-[#1c59c6] font-bold py-3 rounded-xl flex items-center justify-center gap-2"
                >
                  <Download className="w-4 h-4" />
                  Download PNG
                </button>
                <button 
                  onClick={() => setSelectedStudentCard(null)}
                  className="bg-white/20 text-white font-bold py-3 px-6 rounded-xl"
                >
                  Tutup
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
