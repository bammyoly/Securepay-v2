import React from 'react';
import { Link } from 'react-router-dom';

const Footer2 = () => {
  const currentYear = new Date().getFullYear();

  return (
    <footer className="relative bg-white dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 transition-colors duration-300">
      <div className="max-w-7xl mx-auto px-6 pb-12">
        
        {/* Newsletter / Bottom Bar */}
        <div className="pt-12 border-t border-slate-200 dark:border-slate-800 flex flex-col md:flex-row justify-between items-center gap-8">
          
          <div className="text-sm font-bold text-slate-500 dark:text-slate-500">
            © {currentYear} SecurePay Protocol. All rights reserved.
          </div>

          {/* Newsletter Input */}
          <div className="flex w-full md:w-auto items-center p-1.5 rounded-2xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 focus-within:border-indigo-500/50 transition-all">
            <input 
              type="email" 
              placeholder="Updates to your inbox" 
              className="bg-transparent px-4 py-2 text-sm font-bold focus:outline-none w-full md:w-48 text-slate-900 dark:text-white placeholder:text-slate-500"
            />
            <button className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-black transition-all shadow-md active:scale-95">
              Join
            </button>
          </div>

          {/* Social Links */}
          <div className="flex items-center gap-4">
            {['Twitter', 'Discord', 'Github'].map((social) => (
              <a 
                key={social} 
                href="#" 
                className="w-10 h-10 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-center text-slate-500 hover:text-indigo-600 dark:hover:text-indigo-400 hover:border-indigo-500/30 transition-all"
              >
                <span className="sr-only">{social}</span>
                {/* Icons placeholder - can swap for lucide or simple svgs */}
                <div className="w-5 h-5 bg-current opacity-20 rounded-sm"></div>
              </a>
            ))}
          </div>

        </div>
      </div>

      {/* Subtle bottom gradient line */}
      <div className="h-1.5 w-full bg-gradient-to-r from-indigo-600 via-violet-600 to-indigo-600 opacity-50"></div>
    </footer>
  );
};

export default Footer2;