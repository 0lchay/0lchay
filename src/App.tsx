/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useRef, useEffect, ChangeEvent } from 'react';
import { GoogleGenAI } from "@google/genai";
import { 
  Upload, 
  User, 
  Shirt, 
  Sparkles, 
  RefreshCw, 
  Download, 
  Camera,
  X,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Briefcase,
  Footprints,
  Dog,
  Cat,
  Smartphone,
  QrCode
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { QRCodeSVG } from 'qrcode.react';

declare global {
  interface Window {
    aistudio: {
      hasSelectedApiKey: () => Promise<boolean>;
      openSelectKey: () => Promise<void>;
    };
  }
}

// Initialize Gemini API
const genAI = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || '' });

type AppState = 'idle' | 'processing' | 'result' | 'error';

export default function App() {
  const [userImage, setUserImage] = useState<string | null>(null);
  const [itemImage, setItemImage] = useState<string | null>(null);
  const [resultImage, setResultImage] = useState<string | null>(null);
  const [status, setStatus] = useState<AppState>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'upload' | 'camera'>('upload');
  const [hasApiKey, setHasApiKey] = useState<boolean>(true);
  const [showMobileAccess, setShowMobileAccess] = useState<boolean>(false);

  const downloadIndexHtml = async () => {
    try {
      const response = await fetch('/index.html');
      const text = await response.text();
      const blob = new Blob([text], { type: 'text/html' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'index.html';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Failed to download index.html:', err);
    }
  };

  const userFileRef = useRef<HTMLInputElement>(null);
  const itemFileRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const checkApiKey = async () => {
      // If we have a default GEMINI_API_KEY, we're good to go
      if (process.env.GEMINI_API_KEY) {
        setHasApiKey(true);
        return;
      }
      
      // Otherwise, check if the user has selected one
      if (window.aistudio) {
        const selected = await window.aistudio.hasSelectedApiKey();
        setHasApiKey(selected);
      }
    };
    checkApiKey();
  }, []);

  const openKeySelector = async () => {
    if (window.aistudio) {
      await window.aistudio.openSelectKey();
      setHasApiKey(true);
    }
  };

  const resizeImage = (base64Str: string, maxWidth = 1024, maxHeight = 1024): Promise<string> => {
    return new Promise((resolve) => {
      const img = new Image();
      img.src = base64Str;
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let width = img.width;
        let height = img.height;

        if (width > height) {
          if (width > maxWidth) {
            height *= maxWidth / width;
            width = maxWidth;
          }
        } else {
          if (height > maxHeight) {
            width *= maxHeight / height;
            height = maxHeight;
          }
        }

        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx?.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.8));
      };
    });
  };

  const handleFileUpload = async (e: ChangeEvent<HTMLInputElement>, type: 'user' | 'item') => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (event) => {
      const base64 = event.target?.result as string;
      const resized = await resizeImage(base64);
      if (type === 'user') setUserImage(resized);
      else setItemImage(resized);
    };
    reader.readAsDataURL(file);
  };

  const startCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
    } catch (err) {
      console.error("Camera access denied", err);
      setErrorMessage("Camera access denied. Please check permissions.");
    }
  };

  const capturePhoto = () => {
    if (videoRef.current) {
      const canvas = document.createElement('canvas');
      canvas.width = videoRef.current.videoWidth;
      canvas.height = videoRef.current.videoHeight;
      const ctx = canvas.getContext('2d');
      ctx?.drawImage(videoRef.current, 0, 0);
      const base64 = canvas.toDataURL('image/png');
      setUserImage(base64);
      stopCamera();
      setActiveTab('upload');
    }
  };

  const stopCamera = () => {
    if (videoRef.current && videoRef.current.srcObject) {
      const stream = videoRef.current.srcObject as MediaStream;
      stream.getTracks().forEach(track => track.stop());
      videoRef.current.srcObject = null;
    }
  };

  const handleTryOn = async () => {
    if (!userImage || !itemImage) return;

    setStatus('processing');
    setErrorMessage(null);

    try {
      // Create a fresh instance to ensure the latest API key is used
      // Use process.env.API_KEY (user-selected) if available, otherwise fallback to GEMINI_API_KEY
      const apiKey = (process.env.API_KEY || process.env.GEMINI_API_KEY || '').trim();
      const ai = new GoogleGenAI({ apiKey });

      if (!apiKey) {
        throw new Error("No API key found. Please select an API key to continue.");
      }
      const itemBase64 = itemImage.split(',')[1];
      
      const userMimeType = userImage.split(';')[0].split(':')[1] || 'image/jpeg';
      const itemMimeType = itemImage.split(';')[0].split(':')[1] || 'image/jpeg';

      const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash-image',
        contents: {
          parts: [
            {
              inlineData: {
                data: userBase64,
                mimeType: userMimeType,
              },
            },
            {
              inlineData: {
                data: itemBase64,
                mimeType: itemMimeType,
              },
            },
            {
              text: "This is a virtual try-on request. The first image is a subject (a person, a dog, or a cat). The second image is an item (clothing, shoes, a backpack, or a pet accessory). Please generate a new image where the subject from the first image is wearing or carrying the item from the second image. IMPORTANT: If the subject is a person, ensure the item fits their body naturally. If the subject is a dog or a cat, place the clothing or accessory naturally on their body (e.g., a pet sweater, a collar, or a hat). The final output MUST be a full-body shot of the subject. Maintain the subject's identity and the background. If the item is clothing, it should replace the existing clothing. If the item is shoes, they should be on the feet. If the item is a backpack, it should be on the back. Ensure the lighting and shadows match the original scene.",
            },
          ],
        },
        config: {
          imageConfig: {
            aspectRatio: "3:4",
          }
        }
      });

      if (!response.candidates?.[0]) {
        throw new Error("The AI could not process these images. This might be due to safety filters or image quality. Please try with different photos.");
      }

      const candidate = response.candidates[0];
      
      if (candidate.finishReason === 'SAFETY') {
        throw new Error("The generation was blocked by safety filters. Please ensure the photos are appropriate and try again.");
      }

      let foundImage = false;
      for (const part of candidate.content?.parts || []) {
        if (part.inlineData) {
          setResultImage(`data:image/png;base64,${part.inlineData.data}`);
          setStatus('result');
          foundImage = true;
          break;
        }
      }

      if (!foundImage) {
        throw new Error("No image was generated. Please try again with clearer photos or a different item.");
      }

    } catch (err: any) {
      console.error("Try-on error:", err);
      setStatus('error');
      
      let msg = "An unexpected error occurred. Please try again.";
      if (err.message) {
        if (err.message.includes("SAFETY")) {
          msg = "The generation was blocked for safety reasons. Please try different photos.";
        } else if (err.message.includes("Requested entity was not found")) {
          msg = "API Key error. Please select your API key again.";
          setHasApiKey(false);
        } else {
          msg = err.message;
        }
      }
      setErrorMessage(msg);
    }
  };

  const reset = () => {
    setResultImage(null);
    setStatus('idle');
  };

  return (
    <div className="min-h-screen flex flex-col">
      {/* Header */}
      <header className="h-16 border-b border-neutral-200 bg-white flex items-center px-6 sticky top-0 z-50">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 bg-indigo-600 rounded-lg flex items-center justify-center">
            <Sparkles className="text-white w-5 h-5" />
          </div>
          <h1 className="font-display font-bold text-xl tracking-tight">StyleMirror</h1>
        </div>
        <div className="ml-auto flex items-center gap-4">
          <button 
            onClick={() => setShowMobileAccess(!showMobileAccess)}
            className="hidden md:flex items-center gap-2 px-3 py-1.5 bg-neutral-100 hover:bg-neutral-200 rounded-full text-xs font-bold transition-all text-neutral-600"
          >
            <Smartphone className="w-3.5 h-3.5" />
            MOBILE ACCESS
          </button>
          <span className="hidden sm:inline text-xs font-medium text-neutral-500 uppercase tracking-widest">AI Virtual Fitting Room for All</span>
        </div>
      </header>

      <AnimatePresence>
        {showMobileAccess && (
          <motion.div 
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="bg-indigo-900 text-white overflow-hidden border-b border-indigo-800"
          >
            <div className="max-w-6xl mx-auto p-6 flex flex-col md:flex-row items-center justify-center gap-8">
              <div className="bg-white p-3 rounded-2xl shadow-xl shrink-0">
                <QRCodeSVG value={window.location.href} size={140} />
              </div>
              <div className="max-w-md text-center md:text-left">
                <h3 className="text-xl font-bold mb-2 flex items-center gap-2 justify-center md:justify-start">
                  <QrCode className="w-6 h-6" />
                  Open on your phone
                </h3>
                <p className="text-indigo-200 text-sm mb-4">
                  Scan this QR code with your phone's camera to use StyleMirror on the go. 
                  You can also add it to your home screen for a full-app experience!
                </p>
                <div className="flex flex-wrap gap-3 justify-center md:justify-start">
                  <div className="px-3 py-1 bg-indigo-800/50 rounded-lg text-[10px] font-bold uppercase tracking-wider border border-indigo-700">
                    1. Scan QR Code
                  </div>
                  <div className="px-3 py-1 bg-indigo-800/50 rounded-lg text-[10px] font-bold uppercase tracking-wider border border-indigo-700">
                    2. Tap Share / Menu
                  </div>
                  <div className="px-3 py-1 bg-indigo-800/50 rounded-lg text-[10px] font-bold uppercase tracking-wider border border-indigo-700">
                    3. Add to Home Screen
                  </div>
                </div>
                <div className="mt-6 flex justify-center md:justify-start">
                  <button 
                    onClick={downloadIndexHtml}
                    className="flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-500 rounded-xl text-sm font-bold transition-all shadow-lg"
                  >
                    <Download className="w-4 h-4" />
                    Download index.html
                  </button>
                </div>
              </div>
              <button 
                onClick={() => setShowMobileAccess(false)}
                className="absolute top-4 right-4 md:static p-2 hover:bg-white/10 rounded-full transition-colors"
              >
                <X className="w-6 h-6" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <main className="flex-1 max-w-6xl mx-auto w-full p-6 md:p-10">
        {!hasApiKey && (
          <div className="mb-8 p-6 bg-amber-50 border border-amber-200 rounded-2xl flex flex-col md:flex-row items-center justify-between gap-6 shadow-sm">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 bg-amber-100 rounded-full flex items-center justify-center flex-shrink-0">
                <AlertCircle className="text-amber-600 w-6 h-6" />
              </div>
              <div>
                <h3 className="font-display font-bold text-amber-900">API Key Required</h3>
                <p className="text-sm text-amber-700">To use high-quality image generation, please select your Gemini API key.</p>
                <a href="https://ai.google.dev/gemini-api/docs/billing" target="_blank" rel="noopener noreferrer" className="text-xs text-indigo-600 hover:underline mt-1 inline-block">Learn about billing & API keys</a>
              </div>
            </div>
            <button 
              onClick={openKeySelector}
              className="px-6 py-3 bg-indigo-600 text-white rounded-xl font-bold hover:bg-indigo-700 transition-all shadow-lg shadow-indigo-200"
            >
              Select API Key
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
          
          {/* Left Column: Inputs */}
          <div className="lg:col-span-5 space-y-8">
            <section className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display font-semibold text-lg flex items-center gap-2">
                  <User className="w-5 h-5 text-indigo-600" />
                  Step 1: Subject Photo (Person or Pet)
                </h2>
                <div className="flex bg-neutral-100 p-1 rounded-lg text-xs font-medium">
                  <button 
                    onClick={() => { setActiveTab('upload'); stopCamera(); }}
                    className={`px-3 py-1.5 rounded-md transition-all ${activeTab === 'upload' ? 'bg-white shadow-sm text-indigo-600' : 'text-neutral-500'}`}
                  >
                    Upload
                  </button>
                  <button 
                    onClick={() => { setActiveTab('camera'); startCamera(); }}
                    className={`px-3 py-1.5 rounded-md transition-all ${activeTab === 'camera' ? 'bg-white shadow-sm text-indigo-600' : 'text-neutral-500'}`}
                  >
                    Camera
                  </button>
                </div>
              </div>

              <div className="relative aspect-[3/4] rounded-2xl border-2 border-dashed border-neutral-200 bg-neutral-50 overflow-hidden group transition-all hover:border-indigo-300">
                {activeTab === 'upload' ? (
                  userImage ? (
                    <div className="relative w-full h-full bg-neutral-100">
                      <img src={userImage} alt="User" className="w-full h-full object-contain" referrerPolicy="no-referrer" />
                      <button 
                        onClick={() => setUserImage(null)}
                        className="absolute top-3 right-3 p-2 bg-black/50 text-white rounded-full hover:bg-black/70 transition-colors"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  ) : (
                    <button 
                      onClick={() => userFileRef.current?.click()}
                      className="w-full h-full flex flex-col items-center justify-center gap-3 p-6 text-neutral-400 group-hover:text-indigo-500 transition-colors"
                    >
                      <div className="w-12 h-12 rounded-full bg-white shadow-sm flex items-center justify-center">
                        <Upload className="w-6 h-6" />
                      </div>
                      <div className="flex gap-2 mb-1">
                        <User className="w-4 h-4 text-neutral-400" />
                        <Dog className="w-4 h-4 text-neutral-400" />
                        <Cat className="w-4 h-4 text-neutral-400" />
                      </div>
                      <div className="text-center">
                        <p className="font-medium text-neutral-900">Upload Person or Pet Photo</p>
                        <p className="text-sm">Full body photo works best</p>
                      </div>
                    </button>
                  )
                ) : (
                  <div className="relative w-full h-full bg-black">
                    <video ref={videoRef} autoPlay playsInline className="w-full h-full object-cover" />
                    <div className="absolute bottom-6 left-0 right-0 flex justify-center">
                      <button 
                        onClick={capturePhoto}
                        className="w-14 h-14 rounded-full border-4 border-white flex items-center justify-center bg-indigo-600 text-white shadow-lg hover:scale-105 transition-transform"
                      >
                        <Camera className="w-6 h-6" />
                      </button>
                    </div>
                  </div>
                )}
                <input 
                  type="file" 
                  ref={userFileRef} 
                  className="hidden" 
                  accept="image/*" 
                  onChange={(e) => handleFileUpload(e, 'user')} 
                />
              </div>
            </section>

            <section className="space-y-4">
              <h2 className="font-display font-semibold text-lg flex items-center gap-2">
                <Shirt className="w-5 h-5 text-indigo-600" />
                Step 2: Item (Clothing, Shoes, or Bag)
              </h2>
              <div className="relative aspect-[4/3] rounded-2xl border-2 border-dashed border-neutral-200 bg-neutral-50 overflow-hidden group transition-all hover:border-indigo-300">
                {itemImage ? (
                  <div className="relative w-full h-full bg-neutral-100">
                    <img src={itemImage} alt="Item" className="w-full h-full object-contain p-4" referrerPolicy="no-referrer" />
                    <button 
                      onClick={() => setItemImage(null)}
                      className="absolute top-3 right-3 p-2 bg-black/50 text-white rounded-full hover:bg-black/70 transition-colors"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <button 
                    onClick={() => itemFileRef.current?.click()}
                    className="w-full h-full flex flex-col items-center justify-center gap-3 p-6 text-neutral-400 group-hover:text-indigo-500 transition-colors"
                  >
                    <div className="flex gap-4 mb-2">
                      <div className="w-10 h-10 rounded-full bg-white shadow-sm flex items-center justify-center"><Shirt className="w-5 h-5" /></div>
                      <div className="w-10 h-10 rounded-full bg-white shadow-sm flex items-center justify-center"><Footprints className="w-5 h-5" /></div>
                      <div className="w-10 h-10 rounded-full bg-white shadow-sm flex items-center justify-center"><Briefcase className="w-5 h-5" /></div>
                    </div>
                    <div className="text-center">
                      <p className="font-medium text-neutral-900">Upload item photo</p>
                      <p className="text-sm">Works with clothes, shoes, and backpacks</p>
                    </div>
                  </button>
                )}
                <input 
                  type="file" 
                  ref={itemFileRef} 
                  className="hidden" 
                  accept="image/*" 
                  onChange={(e) => handleFileUpload(e, 'item')} 
                />
              </div>
            </section>

            <button
              disabled={!userImage || !itemImage || status === 'processing'}
              onClick={handleTryOn}
              className={`w-full py-4 rounded-xl font-display font-bold text-lg flex items-center justify-center gap-3 transition-all shadow-lg shadow-indigo-200/50 ${
                !userImage || !itemImage || status === 'processing'
                  ? 'bg-neutral-200 text-neutral-400 cursor-not-allowed shadow-none'
                  : 'bg-indigo-600 text-white hover:bg-indigo-700 hover:-translate-y-0.5 active:translate-y-0'
              }`}
            >
              {status === 'processing' ? (
                <>
                  <Loader2 className="w-6 h-6 animate-spin" />
                  AI is processing...
                </>
              ) : (
                <>
                  <Sparkles className="w-6 h-6" />
                  How Does It Suit
                </>
              )}
            </button>

            {/* Detailed Guide */}
            <div className="p-5 rounded-2xl bg-white border border-neutral-200 shadow-sm space-y-3">
              <h4 className="font-display font-bold text-sm flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-indigo-600" />
                How to get the best results?
              </h4>
              <div className="grid grid-cols-1 gap-3 text-xs text-neutral-600">
                <div className="flex gap-3">
                  <div className="w-6 h-6 rounded-full bg-indigo-50 flex-shrink-0 flex items-center justify-center font-bold text-indigo-600">1</div>
                  <p>Use a **full-body photo** where the subject is facing the camera directly.</p>
                </div>
                <div className="flex gap-3">
                  <div className="w-6 h-6 rounded-full bg-indigo-50 flex-shrink-0 flex items-center justify-center font-bold text-indigo-600">2</div>
                  <p>The clothing/item photo should be on a **plain background** (flat lay) or a ghost mannequin.</p>
                </div>
                <div className="flex gap-3">
                  <div className="w-6 h-6 rounded-full bg-indigo-50 flex-shrink-0 flex items-center justify-center font-bold text-indigo-600">3</div>
                  <p>Avoid photos with **busy backgrounds** or other people/animals in the frame.</p>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: Result */}
          <div className="lg:col-span-7">
            <div className="sticky top-24">
              <div className="bg-white rounded-3xl border border-neutral-200 shadow-xl overflow-hidden min-h-[700px] flex flex-col">
                <div className="p-6 border-b border-neutral-100 flex items-center justify-between bg-neutral-50/50">
                  <h3 className="font-display font-semibold text-neutral-900">Virtual Fitting Result</h3>
                  {status === 'result' && (
                    <div className="flex gap-2">
                      <button 
                        onClick={reset}
                        className="p-2 text-neutral-500 hover:bg-neutral-100 rounded-lg transition-colors"
                        title="Start Over"
                      >
                        <RefreshCw className="w-5 h-5" />
                      </button>
                      <a 
                        href={resultImage || '#'} 
                        download="try-on-result.png"
                        className="p-2 text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors"
                        title="Download"
                      >
                        <Download className="w-5 h-5" />
                      </a>
                    </div>
                  )}
                </div>

                <div className="flex-1 flex items-center justify-center p-8 relative">
                  <AnimatePresence mode="wait">
                    {status === 'idle' && (
                      <motion.div 
                        key="idle"
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -10 }}
                        className="text-center space-y-4 max-w-xs"
                      >
                        <div className="w-20 h-20 bg-indigo-50 rounded-full flex items-center justify-center mx-auto">
                          <Sparkles className="w-10 h-10 text-indigo-200" />
                        </div>
                        <div>
                          <p className="font-display font-semibold text-neutral-900">Your result will appear here</p>
                          <p className="text-sm text-neutral-500">Upload a subject (person or pet) and an item to see the magic.</p>
                        </div>
                      </motion.div>
                    )}

                    {status === 'processing' && (
                      <motion.div 
                        key="processing"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="text-center space-y-6"
                      >
                        <div className="relative">
                          <div className="w-24 h-24 border-4 border-indigo-100 border-t-indigo-600 rounded-full animate-spin mx-auto" />
                          <Sparkles className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-8 h-8 text-indigo-600 animate-pulse" />
                        </div>
                        <div className="space-y-2">
                          <p className="font-display font-semibold text-neutral-900 text-lg">Processing your style...</p>
                          <div className="flex flex-col gap-1 text-sm text-neutral-500">
                            <p className="animate-pulse">Analyzing full body pose...</p>
                            <p className="animate-pulse delay-75">Fitting item to your frame...</p>
                            <p className="animate-pulse delay-150">Rendering final look...</p>
                          </div>
                        </div>
                      </motion.div>
                    )}

                    {status === 'result' && resultImage && (
                      <motion.div 
                        key="result"
                        initial={{ opacity: 0, scale: 0.95 }}
                        animate={{ opacity: 1, scale: 1 }}
                        className="w-full h-full flex flex-col items-center gap-4"
                      >
                        <div className="w-full flex justify-start">
                          <div className="bg-green-500 text-white px-3 py-1.5 rounded-full text-xs font-bold flex items-center gap-1.5 shadow-md">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            StyleMirror
                          </div>
                        </div>
                        <div className="relative group rounded-2xl overflow-hidden shadow-2xl max-h-[650px] w-full">
                          <img 
                            src={resultImage} 
                            alt="Result" 
                            className="w-full h-full object-contain"
                            referrerPolicy="no-referrer"
                          />
                        </div>
                        <div className="flex items-center gap-2 text-sm text-neutral-500 bg-neutral-100 px-4 py-2 rounded-full">
                          <Sparkles className="w-4 h-4 text-indigo-600" />
                          Generated using Gemini 2.5 Flash
                        </div>
                      </motion.div>
                    )}

                    {status === 'error' && (
                      <motion.div 
                        key="error"
                        initial={{ opacity: 0, scale: 0.95 }}
                        animate={{ opacity: 1, scale: 1 }}
                        className="text-center space-y-4 max-w-sm px-6"
                      >
                        <div className="w-16 h-16 bg-red-50 rounded-full flex items-center justify-center mx-auto">
                          <AlertCircle className="w-8 h-8 text-red-500" />
                        </div>
                        <div>
                          <p className="font-display font-semibold text-red-900">Generation Failed</p>
                          <p className="text-sm text-red-600/70 mt-1">{errorMessage}</p>
                        </div>
                        <div className="bg-neutral-50 p-4 rounded-xl text-left text-xs text-neutral-500 space-y-2">
                          <p className="font-bold text-neutral-700">Possible reasons:</p>
                          <ul className="list-disc pl-4 space-y-1">
                            <li>Images might be too blurry or low quality.</li>
                            <li>The AI safety filters might have blocked the content.</li>
                            <li>The clothing item is too complex for the current model.</li>
                          </ul>
                        </div>
                        <button 
                          onClick={() => setStatus('idle')}
                          className="w-full py-3 bg-neutral-900 text-white rounded-xl text-sm font-medium hover:bg-neutral-800 transition-colors"
                        >
                          Try with Different Photos
                        </button>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </div>

              {/* Tips Section */}
              <div className="mt-6 grid grid-cols-2 gap-4">
                <div className="p-4 rounded-2xl bg-indigo-50/50 border border-indigo-100">
                  <h4 className="text-xs font-bold text-indigo-600 uppercase tracking-wider mb-2">Best Results</h4>
                  <ul className="text-xs text-indigo-900/70 space-y-1">
                    <li>• Use a clear **Full Body** photo</li>
                    <li>• **Pets** should be standing or sitting</li>
                    <li>• Neutral background works best</li>
                    <li>• Good lighting is essential</li>
                  </ul>
                </div>
                <div className="p-4 rounded-2xl bg-amber-50/50 border border-amber-100">
                  <h4 className="text-xs font-bold text-amber-600 uppercase tracking-wider mb-2">Item Tips</h4>
                  <ul className="text-xs text-amber-900/70 space-y-1">
                    <li>• Use flat lay photos of items</li>
                    <li>• Ensure shoes are clear</li>
                    <li>• Backpacks should be shown fully</li>
                  </ul>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>

      <footer className="py-8 border-t border-neutral-200 bg-white">
        <div className="max-w-6xl mx-auto px-6 flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2 opacity-50">
            <Sparkles className="w-4 h-4" />
            <span className="text-xs font-medium">Powered by Google Gemini AI</span>
          </div>
          <p className="text-xs text-neutral-400">© 2026 StyleMirror. All rights reserved.</p>
        </div>
      </footer>
    </div>
  );
}
