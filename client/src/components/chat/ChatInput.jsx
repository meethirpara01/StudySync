import { createElement, useEffect, useState, useRef } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Send, Smile, Paperclip, Loader2, Link as LinkIcon, X } from 'lucide-react';
import socket from '../../sockets/socketClient';
import { addMessage } from '../../features/chat/chatSlice';
import { motion, AnimatePresence } from 'framer-motion';
import EmojiPicker from 'emoji-picker-react';
import { useTheme } from '../../context/ThemeContext';

const ChatInput = ({ groupId }) => {
  const { isDark } = useTheme();
  const [content, setContent] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [selectedFile, setSelectedFile] = useState(null);
  const [showLinkInput, setShowLinkInput] = useState(false);
  const [linkUrl, setLinkUrl] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [sendError, setSendError] = useState('');
  const typingTimeoutRef = useRef(null);
  const fileInputRef = useRef(null);
  const messageInputRef = useRef(null);
  const dispatch = useDispatch();
  const { user } = useSelector((state) => state.auth);
  const inactiveControlClass = isDark
    ? 'text-white hover:bg-white/10'
    : 'text-black hover:bg-black/5';
  const activeControlClass = isDark
    ? 'text-white bg-white/10'
    : 'text-black bg-black/5';

  useEffect(() => {
    const messageInput = messageInputRef.current;
    if (!messageInput) return;

    messageInput.style.height = 'auto';
    messageInput.style.height = `${Math.min(messageInput.scrollHeight, 128)}px`;
  }, [content]);

  const handleTyping = () => {
    if (!isTyping) {
      setIsTyping(true);
      socket.emit('typing', { group: groupId, userName: user.name });
    }

    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }

    typingTimeoutRef.current = setTimeout(() => {
      setIsTyping(false);
      socket.emit('stop_typing', { group: groupId });
    }, 2000);
  };

  const handleFileChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      setSelectedFile(file);
      // Automatically add a mention of the file in the text area
      setContent((prev) => prev + ` [File: ${file.name}] `);
    }
    // Clear input value so same file can be selected again
    e.target.value = '';
  };

  const onSend = (e) => {
    e.preventDefault();
    if (isSending || (!content.trim() && !selectedFile && !linkUrl.trim())) return;

    let finalContent = content.trim();
    if (showLinkInput && linkUrl.trim()) {
      finalContent = `${linkUrl.trim()} ${content.trim()}`.trim();
    }

    const sendMessageData = (fileData = null) => {
      const messageData = {
        group: groupId,
        sender: user._id,
        content: finalContent,
        type: selectedFile ? 'file' : showLinkInput ? 'link' : 'text',
      };

      if (selectedFile) {
        messageData.fileName = selectedFile.name;
        messageData.fileSize = selectedFile.size;
        messageData.fileData = fileData; // This will be the base64 string
      }

      socket.timeout(10000).emit('send_message', messageData, (timeoutError, response) => {
        setIsSending(false);

        if (timeoutError || !response?.ok || !response.message) {
          setSendError(response?.message || 'Message could not be sent. Please try again.');
          return;
        }

        dispatch(addMessage(response.message));
        setContent('');
        setSelectedFile(null);
        setLinkUrl('');
        setShowLinkInput(false);
        setIsTyping(false);
        setShowEmojiPicker(false);
        setSendError('');
        socket.emit('stop_typing', { group: groupId });
      });
    };

    setIsSending(true);
    setSendError('');
    if (selectedFile) {
      const reader = new FileReader();
      reader.onload = (event) => {
        sendMessageData(event.target.result);
      };
      reader.onerror = () => {
        setIsSending(false);
        setSendError('File could not be read. Please try again.');
      };
      reader.readAsDataURL(selectedFile);
    } else {
      sendMessageData();
    }
  };

  const onEmojiClick = (emojiObject) => {
    setContent((prev) => prev + emojiObject.emoji);
  };

  const onKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      e.currentTarget.form?.requestSubmit();
    }
  };

  return (
    <div className="relative group">
      <AnimatePresence>
        {showEmojiPicker && createElement(
          motion.div,
          {
            initial: { opacity: 0, y: -20 },
            animate: { opacity: 1, y: 0 },
            exit: { opacity: 0, y: -20 },
            className: 'absolute bottom-24 left-0 z-50 shadow-2xl rounded-3xl overflow-hidden',
          },
          <EmojiPicker
              onEmojiClick={onEmojiClick}
              autoFocusSearch={false}
              theme="light"
              searchPlaceholder="Search emoji..."
              width={350}
              height={400}
          />
        )}
      </AnimatePresence>

      <form onSubmit={onSend} className={`relative z-10 flex items-center gap-1.5 sm:gap-3 p-2 sm:p-2.5 rounded-2xl border focus-within:ring-2 transition-all duration-200 ${isDark ? 'bg-[#141414] border-white/10 hover:border-white/20 focus-within:border-white/40 focus-within:ring-white/15 focus-within:shadow-[0_0_10px_rgba(255,255,255,0.14)]' : 'bg-white border-gray-200 hover:border-gray-300 focus-within:border-black/40 focus-within:ring-black/10 focus-within:shadow-[0_0_10px_rgba(0,0,0,0.14)]'}`}>
        <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileChange}
            className="hidden"
            onClick={(e) => e.stopPropagation()}
          />
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              fileInputRef.current?.click();
            }}
            className={`p-2 rounded-lg transition-all duration-200 active:scale-95 ${selectedFile ? activeControlClass : inactiveControlClass}`}
            title="Attach file"
          >
            <Paperclip className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setShowLinkInput(!showLinkInput);
              if (!showLinkInput) setLinkUrl('');
            }}
            className={`p-2 rounded-lg transition-all duration-200 active:scale-95 ${showLinkInput ? activeControlClass : inactiveControlClass}`}
            title="Share link"
          >
            <LinkIcon className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setShowEmojiPicker(!showEmojiPicker)}
            className={`p-2 rounded-lg transition-all duration-200 active:scale-95 ${showEmojiPicker ? activeControlClass : inactiveControlClass}`}
            title="Add emoji"
          >
            <Smile className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 flex flex-col gap-2">
          <AnimatePresence>
            {showLinkInput && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="overflow-hidden"
              >
                <div className={`flex items-center gap-2 px-2 sm:px-3 py-2 rounded-xl border mb-1 ${isDark ? 'bg-black/20 border-white/10' : 'bg-gray-50 border-gray-200'}`}>
                  <LinkIcon className={`w-4 h-4 ${isDark ? 'text-white' : 'text-black'}`} />
                  <input
                    type="url"
                    value={linkUrl}
                    onChange={(e) => setLinkUrl(e.target.value)}
                    onKeyDown={onKeyDown}
                    placeholder="Paste your study resource link here..."
                    className={`min-w-0 flex-1 bg-transparent border-none focus:outline-none focus:ring-0 text-sm font-medium ${isDark ? 'text-white placeholder:text-white/60' : 'text-black placeholder:text-black/60'}`}
                    autoFocus
                  />
                  <button onClick={() => setShowLinkInput(false)} className={`${isDark ? 'text-white' : 'text-black'} hover:text-red-400 transition-colors`}>
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <textarea
            ref={messageInputRef}
            rows={1}
            value={content}
            onChange={(e) => {
              setContent(e.target.value);
              handleTyping();
            }}
            onKeyDown={onKeyDown}
            placeholder={showLinkInput ? "Add a description for your link (optional)..." : "Message this study group..."}
            className={`min-w-0 min-h-10 max-h-32 flex-1 resize-none overflow-y-auto bg-transparent border-none focus:outline-none focus:ring-0 font-medium py-2.5 ${isDark ? 'text-white placeholder:text-white/60' : 'text-black placeholder:text-black/60'} placeholder:font-medium`}
            aria-label="Message this study group"
          />
        </div>

        <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-2">
          <button
            type="submit"
            disabled={isSending || (!content.trim() && !selectedFile && !linkUrl.trim())}
            aria-label="Send message"
            className="bg-[var(--color-primary-background)] text-white p-2.5 rounded-xl font-bold hover:bg-black transition-all duration-200 shadow-sm active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed disabled:active:scale-100 flex items-center justify-center"
          >
            {isSending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
          </button>
        </div>
      </form>
      {sendError && <p className="mt-2 px-4 text-sm font-semibold text-red-500" role="alert">{sendError}</p>}
      
      {/* Visual background decoration */}
      <div className={`absolute -inset-px bg-gradient-to-r via-transparent rounded-2xl opacity-0 group-hover:opacity-100 blur-lg transition-opacity duration-200 pointer-events-none ${isDark ? 'from-white/10 to-white/10' : 'from-black/5 to-black/5'}`} />
    </div>
  );
};

export default ChatInput;
