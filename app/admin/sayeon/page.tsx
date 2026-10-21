'use client';

import React, { useState, useEffect } from 'react';
import { Mail, Shuffle, Check, Trash2, Eye, RefreshCw, Star, ArrowLeft, Lock } from 'lucide-react';
import Link from 'next/link';
import { useAppState } from '@/lib/store';

const STORAGE_KEY = 'jerry_sayeon_v1';

type SayeonStatus = 'pending' | 'approved' | 'used';

interface Sayeon {
  id: string;
  nickname: string;
  content: string;
  createdAt: string;
  status: SayeonStatus;
}

const STATUS_LABEL: Record<SayeonStatus, string> = {
  pending: '⏳ 대기 중',
  approved: '✅ 선택됨',
  used: '🎙️ 방송 사용',
};

const STATUS_COLOR: Record<SayeonStatus, string> = {
  pending: 'bg-slate-100 text-slate-600',
  approved: 'bg-purple-100 text-purple-700',
  used: 'bg-emerald-100 text-emerald-700',
};

export default function AdminSayeonPage() {
  const { isAdmin, isLoaded } = useAppState();
  const [sayeons, setSayeons] = useState<Sayeon[]>([]);
  const [filter, setFilter] = useState<SayeonStatus | 'all'>('all');
  const [picked, setPicked] = useState<Sayeon | null>(null);
  const [pickAnimation, setPickAnimation] = useState(false);

  useEffect(() => {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) setSayeons(JSON.parse(raw));
  }, []);

  const save = (updated: Sayeon[]) => {
    setSayeons(updated);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  };

  const updateStatus = (id: string, status: SayeonStatus) => {
    save(sayeons.map((s) => (s.id === id ? { ...s, status } : s)));
  };

  const deleteSayeon = (id: string) => {
    if (!confirm('이 사연을 삭제하시겠어요?')) return;
    save(sayeons.filter((s) => s.id !== id));
    if (picked?.id === id) setPicked(null);
  };

  const pickRandom = () => {
    const pool = sayeons.filter((s) => s.status === 'pending' || s.status === 'approved');
    if (pool.length === 0) return;
    setPickAnimation(true);
    setPicked(null);

    // 빠른 셔플 애니메이션 후 선택
    let count = 0;
    const interval = setInterval(() => {
      setPicked(pool[Math.floor(Math.random() * pool.length)]);
      count++;
      if (count >= 10) {
        clearInterval(interval);
        const final = pool[Math.floor(Math.random() * pool.length)];
        setPicked(final);
        setPickAnimation(false);
      }
    }, 80);
  };

  if (!isLoaded) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-5xl animate-bounce">🧀</div>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="min-h-screen flex items-center justify-center px-4">
        <div className="text-center space-y-4">
          <Lock className="w-16 h-16 text-slate-300 mx-auto" />
          <h2 className="text-2xl font-black text-slate-700">관리자 전용 페이지</h2>
          <p className="text-slate-400 text-sm">관리자 로그인 후 이용 가능해요.</p>
          <Link href="/admin/login" className="inline-block px-6 py-3 bg-slate-900 text-white font-extrabold rounded-2xl hover:bg-slate-700 transition-all">
            관리자 로그인
          </Link>
        </div>
      </div>
    );
  }

  const filtered = sayeons.filter((s) => filter === 'all' ? true : s.status === filter);
  const counts = {
    all: sayeons.length,
    pending: sayeons.filter((s) => s.status === 'pending').length,
    approved: sayeons.filter((s) => s.status === 'approved').length,
    used: sayeons.filter((s) => s.status === 'used').length,
  };

  return (
    <div className="max-w-4xl mx-auto px-4 py-8 space-y-8">

      {/* 헤더 */}
      <div className="flex items-center justify-between">
        <div className="space-y-1">
          <h1 className="text-3xl font-black text-slate-900 flex items-center gap-2">
            <Mail className="w-7 h-7 text-purple-500" />
            사연 관리
          </h1>
          <p className="text-slate-500 text-sm font-medium">총 {sayeons.length}개의 사연이 있어요</p>
        </div>
        <Link href="/" className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-500 hover:text-slate-900 transition-colors">
          <ArrowLeft className="w-4 h-4" /> 홈으로
        </Link>
      </div>

      {/* 랜덤 뽑기 */}
      <section className="relative overflow-hidden bg-gradient-to-br from-purple-900 via-indigo-900 to-slate-900 rounded-3xl p-8 shadow-2xl">
        <img
          src="/jerrychu-new-avatar.png"
          alt=""
          aria-hidden
          className="absolute right-0 bottom-0 h-full w-auto object-contain opacity-10 pointer-events-none select-none"
          style={{ filter: 'drop-shadow(0 0 30px rgba(167,139,250,0.4))' }}
        />
        <div className="relative z-10 space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-black text-white flex items-center gap-2">
              <Shuffle className="w-5 h-5 text-purple-400" />
              랜덤 사연 뽑기
            </h2>
            <span className="text-purple-300 text-xs font-bold">
              대기/선택된 사연: {counts.pending + counts.approved}개
            </span>
          </div>

          <button
            onClick={pickRandom}
            disabled={counts.pending + counts.approved === 0}
            className="w-full py-4 bg-purple-500 hover:bg-purple-400 disabled:bg-slate-600 disabled:cursor-not-allowed text-white font-extrabold rounded-2xl shadow-lg transition-all hover:-translate-y-0.5 flex items-center justify-center gap-2 text-base"
          >
            <Shuffle className="w-5 h-5" />
            {pickAnimation ? '🎲 뽑는 중...' : '랜덤으로 뽑기!'}
          </button>

          {picked && !pickAnimation && (
            <div className="bg-white/10 backdrop-blur-md border border-white/20 rounded-2xl p-5 space-y-3 animate-fade-in">
              <div className="flex items-center justify-between">
                <span className="text-purple-200 text-xs font-bold">🎙️ 선택된 사연</span>
                <span className={`text-[11px] font-extrabold px-2.5 py-1 rounded-full ${STATUS_COLOR[picked.status]}`}>
                  {STATUS_LABEL[picked.status]}
                </span>
              </div>
              <p className="text-white font-bold text-sm leading-relaxed">{picked.content}</p>
              <div className="flex items-center justify-between">
                <span className="text-purple-300 text-xs">— {picked.nickname}</span>
                <div className="flex gap-2">
                  <button
                    onClick={() => updateStatus(picked.id, 'approved')}
                    className="px-3 py-1.5 bg-purple-500 hover:bg-purple-400 text-white text-xs font-extrabold rounded-xl transition-all flex items-center gap-1"
                  >
                    <Star className="w-3 h-3" /> 선택
                  </button>
                  <button
                    onClick={() => updateStatus(picked.id, 'used')}
                    className="px-3 py-1.5 bg-emerald-500 hover:bg-emerald-400 text-white text-xs font-extrabold rounded-xl transition-all flex items-center gap-1"
                  >
                    <Check className="w-3 h-3" /> 방송 사용
                  </button>
                </div>
              </div>
            </div>
          )}

          {counts.pending + counts.approved === 0 && (
            <p className="text-center text-purple-300 text-sm font-medium">뽑을 수 있는 사연이 없어요 😢</p>
          )}
        </div>
      </section>

      {/* 필터 탭 */}
      <div className="flex gap-2 flex-wrap">
        {(['all', 'pending', 'approved', 'used'] as const).map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`px-4 py-2 rounded-2xl text-sm font-extrabold transition-all ${
              filter === f
                ? 'bg-purple-600 text-white shadow-lg'
                : 'bg-white text-slate-600 border-2 border-slate-200 hover:border-purple-300'
            }`}
          >
            {f === 'all' ? `전체 (${counts.all})` : `${STATUS_LABEL[f]} (${counts[f]})`}
          </button>
        ))}
        <button
          onClick={() => {
            const raw = localStorage.getItem(STORAGE_KEY);
            if (raw) setSayeons(JSON.parse(raw));
          }}
          className="ml-auto px-4 py-2 rounded-2xl text-sm font-extrabold border-2 border-slate-200 text-slate-500 hover:border-purple-300 transition-all flex items-center gap-1.5"
        >
          <RefreshCw className="w-3.5 h-3.5" /> 새로고침
        </button>
      </div>

      {/* 사연 목록 */}
      <section className="space-y-3">
        {filtered.length === 0 ? (
          <div className="text-center py-16 text-slate-400 text-sm font-medium">
            <p className="text-4xl mb-3">💌</p>
            {filter === 'all' ? '아직 받은 사연이 없어요!' : '이 상태의 사연이 없어요!'}
          </div>
        ) : (
          filtered.map((s) => (
            <div
              key={s.id}
              className={`bg-white rounded-2xl p-5 shadow-sm border-2 transition-all hover:shadow-md ${
                picked?.id === s.id ? 'border-purple-400 ring-2 ring-purple-200' : 'border-slate-100'
              }`}
            >
              <div className="flex items-start justify-between gap-4">
                <div className="flex-1 space-y-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-extrabold text-slate-900 text-sm">{s.nickname}</span>
                    <span className={`text-[11px] font-extrabold px-2.5 py-0.5 rounded-full ${STATUS_COLOR[s.status]}`}>
                      {STATUS_LABEL[s.status]}
                    </span>
                    <span className="text-[11px] text-slate-400 font-medium">
                      {new Date(s.createdAt).toLocaleString('ko-KR', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                  <p className="text-sm text-slate-700 font-medium leading-relaxed">{s.content}</p>
                </div>

                {/* 액션 버튼들 */}
                <div className="flex flex-col gap-2 shrink-0">
                  {s.status === 'pending' && (
                    <button
                      onClick={() => updateStatus(s.id, 'approved')}
                      title="선택"
                      className="p-2 rounded-xl bg-purple-100 hover:bg-purple-200 text-purple-600 transition-all"
                    >
                      <Star className="w-4 h-4" />
                    </button>
                  )}
                  {(s.status === 'pending' || s.status === 'approved') && (
                    <button
                      onClick={() => updateStatus(s.id, 'used')}
                      title="방송 사용"
                      className="p-2 rounded-xl bg-emerald-100 hover:bg-emerald-200 text-emerald-600 transition-all"
                    >
                      <Check className="w-4 h-4" />
                    </button>
                  )}
                  {s.status === 'used' && (
                    <button
                      onClick={() => updateStatus(s.id, 'pending')}
                      title="대기로 되돌리기"
                      className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-500 transition-all"
                    >
                      <RefreshCw className="w-4 h-4" />
                    </button>
                  )}
                  <button
                    onClick={() => deleteSayeon(s.id)}
                    title="삭제"
                    className="p-2 rounded-xl bg-red-100 hover:bg-red-200 text-red-500 transition-all"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          ))
        )}
      </section>
    </div>
  );
}
