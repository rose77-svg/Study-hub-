import { GraduationCap, BookOpen, Users, MessageSquare } from 'lucide-react';

const features = [
  { icon: Users, title: 'Study Groups', desc: 'Create or join groups by subject, course, or interest' },
  { icon: BookOpen, title: 'Shared Resources', desc: 'Centralized library for files, videos, and PDFs' },
  { icon: MessageSquare, title: 'Real-time Collaboration', desc: 'Chat, annotate, and whiteboard together live' },
];

export default function AuthLayout({ children }) {
  return (
    <div className="min-h-screen flex">
      <div className="flex-1 flex items-center justify-center p-6 lg:p-12 bg-white">
        <div className="w-full max-w-md">
          <div className="flex items-center gap-2.5 mb-8">
            <div className="w-10 h-10 rounded-xl bg-brand-600 flex items-center justify-center">
              <GraduationCap size={22} className="text-white" />
            </div>
            <span className="text-xl font-bold text-ink-900">StudyHub</span>
          </div>
          {children}
        </div>
      </div>

      <div className="hidden lg:flex flex-1 bg-ink-900 relative overflow-hidden">
        <div className="absolute inset-0 opacity-20" style={{
          backgroundImage: 'radial-gradient(circle at 25% 30%, #3aa1ff 0%, transparent 50%), radial-gradient(circle at 75% 70%, #2483f5 0%, transparent 50%)',
        }} />
        <div className="relative flex flex-col justify-center px-16 text-white">
          <h1 className="text-4xl font-bold leading-tight mb-4">
            Learn together,<br />achieve more.
          </h1>
          <p className="text-lg text-ink-300 mb-12 max-w-md">
            An integrated platform for collaborative learning resources, annotations, wikis, whiteboards, quizzes, and study sessions in one place.
          </p>
          <div className="space-y-5 max-w-md">
            {features.map((f) => (
              <div key={f.title} className="flex items-start gap-4">
                <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center shrink-0 backdrop-blur-sm">
                  <f.icon size={20} className="text-brand-300" />
                </div>
                <div>
                  <h3 className="font-semibold text-white">{f.title}</h3>
                  <p className="text-sm text-ink-400">{f.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
