'use client';

import React, { useState } from 'react';
import { Mail, Send, CheckCircle, ArrowLeft } from 'lucide-react';
import Link from 'next/link';

const STORAGE_KEY = 'jerry_sayeon_v1';

export default function SayeonPage() {
  const [nickname, setNickname] = useState('');
  const [content, setContent] = useState('');
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const trimmedContent = content.trim();
    if (trimmedContent.length < 10) {
      setError('사연 내용을 10자 이상 작성해 주세요 😢');
      return;
    }
    if (!isAnonymous && nickname.trim().length === 0) {
      setError('닉네임을 입력하거나 익명을 선택해 주세요!');
      return;
    }

    const newEntry = {
      id: `sayeon-${Date.now()}`,
      nickname: isAnonymous ? '익명' : nickname.trim(),
      content: trimmedContent,
      createdAt: new Date().toISOString(),
      status: 'pending', // pending | approved | used
    };

    try {
      const existing = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
      localStorage.setItem(STORAGE_KEY, JSON.stringify([newEntry, ...existing]));
      setSubmitted(true);
    } catch {
      setError('저장 중 오류가 발생했어요. 다시 시도해 주세요!');
    }
  };

  if (submitted) {
    return (
      <div className="min-h-screen flex items-center justify-center px-4 bg-gradient-to-br from-purple-50 to-indigo-50">
        <div className="max-w-md w-full text-center space-y-6">
          <div className="text-8xl animate-bounce">💌</div>
          <div className="bg-white rounded-3xl p-8 shadow-2xl border border-purple-100 space-y-4">
            <CheckCircle className="w-12 h-12 text-purple-500 mx-auto" />
            <h2 className="text-2xl font-black text-slate-900">사연이 전달됐어요!</h2>
            <p className="text-slate-500 text-sm font-medium">
              제리츄가 소중한 사연을 잘 받았어요 🎙️<br />
              방송에서 랜덤으로 뽑히거나 제리츄가 직접 골라<br />
              읽어줄 수도 있어요! 기대해 주세요 ✨
            </p>
            <div className="flex gap-3 justify-center">
              <button
                onClick={() => { setSubmitted(false); setContent(''); setNickname(''); setIsAnonymous(false); }}
                className="px-5 py-2.5 bg-purple-100 hover:bg-purple-200 text-purple-700 font-extrabold rounded-2xl transition-all text-sm"
              >
                또 보내기
              </button>
              <Link
                href="/"
                className="px-5 py-2.5 bg-purple-600 hover:bg-purple-500 text-white font-extrabold rounded-2xl transition-all text-sm inline-flex items-center gap-2"
              >
                <ArrowLeft className="w-4 h-4" /> 홈으로
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-purple-50 via-indigo-50 to-slate-50">
      {/* 상단 배너 */}
      <div className="relative overflow-hidden bg-gradient-to-r from-purple-800 via-indigo-800 to-slate-900 py-12 px-4 text-center">
        {/* 반투명 New 제리츄 장식 */}
        <img
          src="/jerrychu-new-avatar.png"
          alt=""
          aria-hidden
          className="absolute right-0 bottom-0 h-full w-auto object-contain object-right-bottom opacity-10 pointer-events-none select-none"
          style={{ filter: 'drop-shadow(0 0 40px rgba(167,139,250,0.5))' }}
        />
        <div className="relative z-10 space-y-3">
          <div className="text-5xl">💌</div>
          <h1 className="text-3xl md:text-4xl font-black text-white">제리츄에게 사연 보내기</h1>
          <p className="text-purple-200 text-sm font-medium max-w-md mx-auto">
            방송에서 읽어줬으면 하는 이야기나<br />
            제리츄에게 전하고 싶은 말을 남겨주세요 🎙️
          </p>
        </div>
      </div>

      {/* 폼 */}
      <div className="max-w-2xl mx-auto px-4 py-10">
        <form onSubmit={handleSubmit} className="bg-white rounded-3xl shadow-xl border border-slate-100 p-8 space-y-6">

          {/* 닉네임 */}
          <div className="space-y-2">
            <label className="block text-sm font-extrabold text-slate-700">
              닉네임 <span className="text-purple-500">*</span>
            </label>
            <div className="flex gap-3 items-center">
              <input
                type="text"
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                disabled={isAnonymous}
                placeholder={isAnonymous ? '익명으로 제출됩니다' : 'SOOP 닉네임을 입력하세요'}
                maxLength={20}
                className="flex-1 rounded-2xl border-2 border-slate-200 focus:border-purple-400 outline-none px-4 py-3 text-sm font-medium text-slate-900 disabled:bg-slate-50 disabled:text-slate-400 transition-colors"
              />
              <label className="flex items-center gap-2 cursor-pointer shrink-0">
                <input
                  type="checkbox"
                  checked={isAnonymous}
                  onChange={(e) => setIsAnonymous(e.target.checked)}
                  className="w-4 h-4 accent-purple-500"
                />
                <span className="text-sm font-bold text-slate-600">익명</span>
              </label>
            </div>
          </div>

          {/* 사연 내용 */}
          <div className="space-y-2">
            <label className="block text-sm font-extrabold text-slate-700">
              사연 내용 <span className="text-purple-500">*</span>
              <span className="text-xs font-normal text-slate-400 ml-2">(10자 이상)</span>
            </label>
            <textarea
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="제리츄에게 전하고 싶은 이야기를 자유롭게 써주세요! ✍️&#10;방송 중에 읽어드릴 수 있어요."
              rows={6}
              maxLength={500}
              className="w-full rounded-2xl border-2 border-slate-200 focus:border-purple-400 outline-none px-4 py-3 text-sm font-medium text-slate-900 resize-none transition-colors"
            />
            <div className="text-right text-xs text-slate-400 font-medium">{content.length} / 500자</div>
          </div>

          {/* 안내문 */}
          <div className="bg-purple-50 rounded-2xl p-4 text-xs text-purple-700 font-medium space-y-1 border border-purple-100">
            <p>📌 보내신 사연은 제리츄가 직접 확인해요</p>
            <p>🎙️ 랜덤 뽑기 또는 직접 선택으로 방송에서 읽어드려요</p>
            <p>🔒 개인정보(연락처 등)는 사연에 포함하지 마세요</p>
          </div>

          {/* 에러 메시지 */}
          {error && (
            <div className="bg-red-50 text-red-600 rounded-2xl px-4 py-3 text-sm font-bold border border-red-100">
              ⚠️ {error}
            </div>
          )}

          {/* 제출 버튼 */}
          <button
            type="submit"
            className="w-full flex items-center justify-center gap-2 py-4 bg-purple-600 hover:bg-purple-500 active:bg-purple-700 text-white font-extrabold rounded-2xl shadow-lg transition-all hover:-translate-y-0.5 text-base"
          >
            <Send className="w-5 h-5" />
            사연 보내기
          </button>
        </form>

        <div className="text-center mt-6">
          <Link href="/" className="text-sm text-slate-400 font-medium hover:text-purple-500 transition-colors inline-flex items-center gap-1">
            <ArrowLeft className="w-3.5 h-3.5" /> 홈으로 돌아가기
          </Link>
        </div>
      </div>
    </div>
  );
}
