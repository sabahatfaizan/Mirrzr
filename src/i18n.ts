import { getSetting } from './db';

const bn: Record<string, string> = {
  'New Exam': 'নতুন পরীক্ষা', 'My Exams': 'আমার পরীক্ষা', 'Scan Sheet': 'উত্তরপত্র স্ক্যান', 'Performance': 'অগ্রগতি', 'Settings': 'সেটিংস',
  'Dashboard': 'ড্যাশবোর্ড', 'Exams': 'পরীক্ষা', 'MARKS OBTAINED': 'প্রাপ্ত নম্বর', 'Analysis Report': 'ফলাফল বিশ্লেষণ',
  'Correct': 'সঠিক', 'Incorrect': 'ভুল', 'Skipped': 'বাদ', 'Accuracy': 'নির্ভুলতা', 'Check photo': 'ছবি দেখুন', 'Question': 'প্রশ্ন',
  'Save attempt': 'ফলাফল সংরক্ষণ', 'Saved': 'সংরক্ষিত', 'Re-scan': 'আবার স্ক্যান', 'Share result': 'ফলাফল শেয়ার',
  'Answer key': 'উত্তরমালা', 'Save exam': 'পরীক্ষা সংরক্ষণ', 'Take photo': 'ছবি তুলুন', 'Choose from gallery': 'গ্যালারি থেকে নিন',
  'Match with key': 'উত্তরমালার সাথে মেলান', 'Scan sheet': 'উত্তরপত্র স্ক্যান', 'Ask about this question': 'এই প্রশ্ন নিয়ে জিজ্ঞাসা',
};
export const tr = (s: string) => (getSetting('lang') === 'bn' ? bn[s] ?? s : s);
