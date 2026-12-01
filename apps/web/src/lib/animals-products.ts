const NAMES: Record<string, string> = {
  'aquarium-fish': 'Aquarium & Fish OS', boarding: 'Animal Boarding OS', 'dog-trainer': 'Dog Training OS',
  grooming: 'Pet Grooming OS', 'pet-foods': 'Pet Foods OS', 'pet-shop': 'Pet Shop OS', veterinarian: 'Veterinary Practice OS', other: 'Animals OS',
};

export function animalsProductName(industryKey: string): string {
  return NAMES[industryKey.split('.').slice(1).join('.')] ?? 'Animals OS';
}
