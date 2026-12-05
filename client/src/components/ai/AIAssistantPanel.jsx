import { useState, useRef, useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { askAI, reset } from '../../features/ai/aiSlice';
import { Sparkles, Send, Loader2, BookOpen, Wand2, ShieldCheck, Zap, AlertCircle } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { useTheme } from '../../context/ThemeContext';

const AIAssistantPanel = ({ groupId }) => {
  const { isDark } = useTheme();
  const [prompt, setPrompt] = useState('');
  const dispatch = useDispatch();
  const { aiResponses, isLoading, isError, message } = useSelector((state) => state.ai);
  const scrollRef = useRef(null);
  const promptInputRef = useRef(null);

  const scrollToBottom = () => {
    scrollRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [aiResponses]);

  useEffect(() => {
    const promptInput = promptInputRef.current;
    if (!promptInput) return;

    promptInput.style.height = 'auto';
    promptInput.style.height = `${Math.min(promptInput.scrollHeight, 128)}px`;
  }, [prompt]);

  const onAsk = (e) => {
    e.preventDefault();
    if (!prompt.trim()) return;

    dispatch(askAI({ prompt, context: `Study group ${groupId}`, groupId }));
    setPrompt('');
  };

  const onPromptKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      e.currentTarget.form?.requestSubmit();
    }
  };

  return (
    <div className={`flex flex-col h-full min-h-0 ${isDark ? 'bg-[#1a1a1a]' : 'bg-white'} relative overflow-hidden`}>
      {/* AI Header */}
      <div className={`px-4 sm:px-6 md:px-8 py-3 sm:py-4 md:py-5 ${isDark ? 'bg-[#0F0F0F]' : 'bg-white'} flex items-center justify-between sticky top-0 z-10 backdrop-blur-md`}>
        <div className="flex items-center gap-2 sm:gap-3 md:gap-4 min-w-0">
          <div className={`${isDark ? 'bg-amber-900/40' : 'bg-amber-50'} p-2 sm:p-2.5 rounded-lg text-amber-500 flex-shrink-0`}>
            <Sparkles className="w-4 sm:w-5 h-4 sm:h-5" />
          </div>
          <div className="min-w-0">
            <h3 className={`text-base sm:text-lg font-bold ${isDark ? 'text-white' : 'text-gray-900'} truncate`}>AI Study Assistant</h3>
            <p className={`text-xs font-medium ${isDark ? 'text-gray-500' : 'text-gray-500'} flex items-center gap-1.5 mt-0.5 truncate`}>
              <Zap className="w-2.5 sm:w-3 h-2.5 sm:h-3 text-amber-400 fill-amber-400 flex-shrink-0" />
              <span className="truncate">Gemini AI</span>
            </p>
          </div>
        </div>
        <div className={`flex items-center gap-1.5 sm:gap-2 ${isDark ? 'bg-emerald-900/40' : 'bg-emerald-50'} px-2 sm:px-3 py-1.5 rounded-lg ${isDark ? 'text-emerald-300' : 'text-emerald-700'} font-semibold text-xs sm:text-xs border ${isDark ? 'border-emerald-800/60' : 'border-emerald-200'} flex-shrink-0`}>
          <ShieldCheck className="w-3 sm:w-3.5 h-3 sm:h-3.5 flex-shrink-0" />
          <span className="hidden sm:inline">Verified</span>
        </div>
      </div>

      {/* Responses Area */}
      <div className={`flex-1 min-h-0 overflow-y-auto px-3 sm:px-6 md:px-8 py-3 sm:py-5 md:py-6 scrollbar-thin ${isDark ? 'scrollbar-thumb-gray-700' : 'scrollbar-thumb-gray-200'} scrollbar-track-transparent`}>
        <div className="mx-auto flex min-h-full w-full max-w-[820px] flex-col space-y-3 sm:space-y-4 md:space-y-5">
        {aiResponses.length > 0 ? (
          <AnimatePresence mode="popLayout" initial={false}>
            {aiResponses.map((res, index) => (
              <motion.div
                key={index}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                className={`flex flex-col ${res.type === 'user' ? 'items-end' : 'items-start'} space-y-3`}
              >
                {res.type === 'user' ? (
                  // USER MESSAGE
                  <div className="flex items-end gap-2 sm:gap-4 max-w-4xl">
                    <div className="bg-blue-500 text-white px-4 sm:px-6 py-3 rounded-[1.5rem] sm:rounded-[2rem] rounded-br-none border border-blue-600 shadow-md break-words">
                      <p className="text-white leading-relaxed font-medium">{res.content}</p>
                    </div>
                    <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-blue-500 text-white flex items-center justify-center font-black shadow-sm flex-shrink-0">
                      <span className="text-lg">👤</span>
                    </div>
                  </div>
                ) : (
                  // AI RESPONSE
                  <div className="flex items-start gap-2 sm:gap-4 w-full min-w-0">
                    <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-amber-500 text-white flex items-center justify-center font-black shadow-sm flex-shrink-0 mt-1">
                      <Sparkles className="w-6 h-6" />
                    </div>
                    <div className={`min-w-0 p-4 sm:p-6 rounded-[1.5rem] sm:rounded-[2rem] rounded-tl-none border shadow-sm/50 w-full ${isDark ? 'bg-white border-gray-200' : 'bg-gray-50 border-gray-100'}`}>
                      <ReactMarkdown 
                        remarkPlugins={[remarkGfm]}
                        components={{
                          h1: ({node, ...props}) => <h1 className={`text-xl font-black ${isDark ? 'text-black' : 'text-gray-900'} mb-3 mt-4 first:mt-0`} {...props} />,
                          h2: ({node, ...props}) => <h2 className={`text-lg font-black ${isDark ? 'text-black' : 'text-gray-900'} mb-2 mt-3`} {...props} />,
                          h3: ({node, ...props}) => <h3 className={`text-base font-bold ${isDark ? 'text-gray-900' : 'text-gray-800'} mb-2 mt-2`} {...props} />,
                          p: ({node, ...props}) => <p className={`${isDark ? 'text-black' : 'text-gray-800'} mb-3 leading-relaxed`} {...props} />,
                          ul: ({node, ...props}) => <ul className={`list-disc list-inside space-y-2 mb-3 ${isDark ? 'text-black' : 'text-gray-800'}`} {...props} />,
                          ol: ({node, ...props}) => <ol className={`list-decimal list-inside space-y-2 mb-3 ${isDark ? 'text-black' : 'text-gray-800'}`} {...props} />,
                          li: ({node, ...props}) => <li className={isDark ? 'text-black' : 'text-gray-800'} {...props} />,
                          code: ({node, inline, ...props}) => inline 
                            ? <code className={`${isDark ? 'bg-gray-100 text-blue-600' : 'bg-white text-amber-600'} px-2 py-1 rounded font-bold text-sm`} {...props} />
                            : <code className={`block ${isDark ? 'bg-gray-100 border-gray-300 text-black' : 'bg-white border-gray-200 text-gray-800'} p-3 rounded border overflow-x-auto text-sm font-mono my-3`} {...props} />,
                          pre: ({node, ...props}) => <pre className={`${isDark ? 'bg-gray-100 border-gray-300' : 'bg-white border-gray-200'} p-3 rounded border overflow-x-auto my-3`} {...props} />,
                          blockquote: ({node, ...props}) => <blockquote className={`border-l-4 border-amber-500 pl-4 italic ${isDark ? 'text-gray-700' : 'text-gray-700'} my-3`} {...props} />,
                          table: ({node, ...props}) => <table className={`w-full border-collapse border ${isDark ? 'border-gray-300' : 'border-gray-200'} my-3 text-sm`} {...props} />,
                          th: ({node, ...props}) => <th className={`border p-2 font-bold text-left ${isDark ? 'border-gray-300 bg-gray-200 text-black' : 'border-gray-200 bg-gray-100 text-gray-900'}`} {...props} />,
                          td: ({node, ...props}) => <td className={`border p-2 ${isDark ? 'border-gray-300 text-black' : 'border-gray-200 text-gray-800'}`} {...props} />,
                        }}
                      >
                        {res.content}
                      </ReactMarkdown>
                    </div>
                  </div>
                )}
              </motion.div>
            ))}
          </AnimatePresence>
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center text-center space-y-5 sm:space-y-8 max-w-sm mx-auto px-2">
            <div className="relative">
              <div className="absolute -inset-4 bg-amber-100/50 rounded-full blur-2xl animate-pulse" />
              <div className={`relative ${isDark ? 'bg-amber-900/30' : 'bg-amber-50'} p-5 sm:p-8 rounded-[2rem] sm:rounded-[3rem] text-amber-400 shadow-xl shadow-amber-500/10`}>
                <Sparkles className="w-12 h-12 sm:w-16 sm:h-16" />
              </div>
            </div>
            <div>
              <h4 className={`text-xl sm:text-2xl font-black ${isDark ? 'text-white' : 'text-gray-900'} mb-2`}>Need Help Studying?</h4>
              <p className={`${isDark ? 'text-gray-400' : 'text-gray-500'} font-medium leading-relaxed mb-4 sm:mb-6`}>Ask me anything about your current subject. I can explain concepts, summarize topics, or generate practice quizzes!</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3">
                <button className={`${isDark ? 'bg-gray-800 border-gray-700 text-gray-300 hover:bg-gray-700' : 'bg-gray-50 border-gray-100 text-gray-600 hover:bg-white hover:border-amber-200'} p-3 sm:p-4 rounded-2xl text-xs font-bold uppercase tracking-wide sm:tracking-widest border transition-all active:scale-95 shadow-sm`}>"Explain Quantum Physics"</button>
                <button className={`${isDark ? 'bg-gray-800 border-gray-700 text-gray-300 hover:bg-gray-700' : 'bg-gray-50 border-gray-100 text-gray-600 hover:bg-white hover:border-amber-200'} p-3 sm:p-4 rounded-2xl text-xs font-bold uppercase tracking-wide sm:tracking-widest border transition-all active:scale-95 shadow-sm`}>"Summarize these notes"</button>
              </div>
            </div>
          </div>
        )}
        
        {isLoading && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex items-center gap-4 w-full"
          >
            <div className="w-10 h-10 rounded-xl bg-amber-500 text-white flex items-center justify-center animate-pulse">
              <Sparkles className="w-6 h-6" />
            </div>
            <div className="bg-gray-50 px-6 py-4 rounded-full border border-gray-100 flex items-center gap-3">
              <Loader2 className="w-5 h-5 animate-spin text-amber-500" />
              <span className="text-xs font-bold text-gray-400 uppercase tracking-widest">Generating Insight...</span>
            </div>
          </motion.div>
        )}
        
        {isError && (
          <div className={`${isDark ? 'bg-red-900/30 border-red-800/50 text-red-400' : 'bg-red-50 border-red-100 text-red-600'} border p-6 rounded-3xl flex items-center gap-4 w-full shadow-sm`}>
            <AlertCircle className="w-8 h-8" />
            <div>
              <p className="font-black text-sm uppercase tracking-widest mb-1">Error Encountered</p>
              <p className="font-bold text-lg">{message}</p>
            </div>
          </div>
        )}
        
        <div ref={scrollRef} />
        </div>
      </div>

      {/* AI Input Area */}
      <div className="p-4 sm:p-6">
        <form onSubmit={onAsk} className={`relative mx-auto flex w-full max-w-[820px] items-center gap-1.5 sm:gap-3 p-2 sm:p-2.5 rounded-2xl border focus-within:ring-2 transition-all duration-200 ${isDark ? 'bg-[#141414] border-white/10 hover:border-white/20 focus-within:border-white/40 focus-within:ring-white/15 focus-within:shadow-[0_0_10px_rgba(255,255,255,0.14)]' : 'bg-white border-gray-200 hover:border-gray-300 focus-within:border-black/40 focus-within:ring-black/10 focus-within:shadow-[0_0_10px_rgba(0,0,0,0.14)]'}`}>
          <div className={`shrink-0 p-2 rounded-lg ${isDark ? 'text-white' : 'text-black'}`}>
            <Wand2 className="w-4 h-4" />
          </div>
          <textarea
            ref={promptInputRef}
            rows={1}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={onPromptKeyDown}
            placeholder="Ask AI..."
            aria-label="Ask the AI study assistant"
            className={`min-w-0 min-h-10 max-h-32 flex-1 resize-none overflow-y-auto bg-transparent border-none focus:outline-none focus:ring-0 font-medium py-2.5 ${isDark ? 'text-white placeholder:text-white/60' : 'text-black placeholder:text-black/60'} placeholder:font-medium`}
          />
          <button
            type="submit"
            disabled={isLoading || !prompt.trim()}
            aria-label="Send prompt"
            className="shrink-0 bg-[#388250] text-white p-2.5 rounded-xl font-bold hover:bg-[#2f7045] transition-all duration-200 shadow-sm active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed disabled:active:scale-100 flex items-center justify-center"
          >
            {isLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
          </button>
        </form>
      </div>
    </div>
  );
};

export default AIAssistantPanel;
