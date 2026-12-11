/**
 * Type & Dữ liệu Bảng Hướng Dẫn Kích Thước Thể Thao (Dynamic Category-Aware Size Guide)
 */

export type SizeGuideCategoryType = 'shoes' | 'apparel' | 'football' | 'gloves' | 'boxing' | 'racket' | 'none';

export interface ShoeSizeRow {
  eu: string;
  us: string;
  uk: string;
  cm: number;
  inches: string;
}

export interface ApparelSizeRow {
  size: string;
  heightCm: string;
  weightKg: string;
  chestCm: string;
  waistCm: string;
}

export interface FootballSizeRow {
  sizeNumber: string;
  circumferenceCm: string;
  weightGrams: string;
  recommendedAge: string;
  fieldStandard: string;
}

export interface GloveSizeRow {
  size: string;
  palmLengthCm: string;
  palmWidthCm: string;
  recommendedHand: string;
}

export interface BoxingOzSizeRow {
  ozSize: string;
  equivalentLetter: string;
  bodyWeightKg: string;
  handCircumferenceCm: string;
  usagePurpose: string;
}

export interface BoxingLetterSizeRow {
  letterSize: string;
  equivalentOz: string;
  handWidthCm: string;
  handLengthCm: string;
  recommendedUser: string;
}

export interface RacketWeightSizeRow {
  specCode: string;
  weightGrams: string;
  wristStrength: string;
  playStyle: string;
}

// Bảng dữ liệu Giày Đá Bóng chuẩn Quốc Tế
export const SHOE_SIZE_DATA: ShoeSizeRow[] = [
  { eu: '38', us: '5.5', uk: '5.0', cm: 24.0, inches: '9.4' },
  { eu: '39', us: '6.5', uk: '6.0', cm: 24.5, inches: '9.6' },
  { eu: '40', us: '7.0', uk: '6.5', cm: 25.0, inches: '9.8' },
  { eu: '41', us: '8.0', uk: '7.5', cm: 25.5, inches: '10.0' },
  { eu: '42', us: '8.5', uk: '8.0', cm: 26.0, inches: '10.2' },
  { eu: '43', us: '9.5', uk: '9.0', cm: 26.5, inches: '10.4' },
  { eu: '44', us: '10.0', uk: '9.5', cm: 27.0, inches: '10.6' },
  { eu: '45', us: '11.0', uk: '10.5', cm: 27.5, inches: '10.8' },
];

// Bảng dữ liệu Quần Áo Thể Thao chuẩn Việt Nam & Châu Á
export const APPAREL_SIZE_DATA: ApparelSizeRow[] = [
  { size: 'S', heightCm: '155 - 165 cm', weightKg: '48 - 56 kg', chestCm: '86 - 90 cm', waistCm: '70 - 74 cm' },
  { size: 'M', heightCm: '165 - 170 cm', weightKg: '57 - 65 kg', chestCm: '91 - 95 cm', waistCm: '75 - 79 cm' },
  { size: 'L', heightCm: '170 - 175 cm', weightKg: '66 - 74 kg', chestCm: '96 - 100 cm', waistCm: '80 - 84 cm' },
  { size: 'XL', heightCm: '175 - 182 cm', weightKg: '75 - 82 kg', chestCm: '101 - 106 cm', waistCm: '85 - 90 cm' },
  { size: 'XXL', heightCm: '180 - 188 cm', weightKg: '83 - 92 kg', chestCm: '107 - 112 cm', waistCm: '91 - 96 cm' },
  { size: '3XL', heightCm: '185 - 195 cm', weightKg: '93 - 105 kg', chestCm: '113 - 120 cm', waistCm: '97 - 104 cm' },
];

// Bảng dữ liệu Quả Bóng Đá Tiêu Chuẩn FIFA
export const FOOTBALL_SIZE_DATA: FootballSizeRow[] = [
  { sizeNumber: 'Size 3', circumferenceCm: '58 - 60 cm', weightGrams: '310 - 340g', recommendedAge: 'Dưới 8 tuổi', fieldStandard: 'Tập luyện thiếu nhi' },
  { sizeNumber: 'Size 4', circumferenceCm: '63.5 - 66 cm', weightGrams: '350 - 390g', recommendedAge: '8 - 12 tuổi', fieldStandard: 'Sân Futsal / Sân 5 người' },
  { sizeNumber: 'Size 5', circumferenceCm: '68 - 70 cm', weightGrams: '410 - 450g', recommendedAge: 'Từ 13 tuổi trở lên', fieldStandard: 'Sân 7 / Sân 11 Tiêu chuẩn Quốc tế' },
];

// Bảng dữ liệu Găng Tay Thủ Môn
export const GLOVE_SIZE_DATA: GloveSizeRow[] = [
  { size: 'Size 7', palmLengthCm: '17.0 - 18.0 cm', palmWidthCm: '7.5 - 8.0 cm', recommendedHand: 'Bàn tay nhỏ / Thiếu niên' },
  { size: 'Size 8', palmLengthCm: '18.0 - 19.0 cm', palmWidthCm: '8.0 - 8.5 cm', recommendedHand: 'Bàn tay vừa (Phổ biến)' },
  { size: 'Size 9', palmLengthCm: '19.0 - 20.0 cm', palmWidthCm: '8.5 - 9.0 cm', recommendedHand: 'Bàn tay lớn' },
  { size: 'Size 10', palmLengthCm: '20.0 - 21.5 cm', palmWidthCm: '9.0 - 10.0 cm', recommendedHand: 'Bàn tay rất lớn' },
];

// Bảng dữ liệu Găng Tay Boxing / Võ Thuật theo Trọng Lượng (oz)
export const BOXING_OZ_SIZE_DATA: BoxingOzSizeRow[] = [
  {
    ozSize: '8oz',
    equivalentLetter: 'Size S',
    bodyWeightKg: 'Dưới 55 kg',
    handCircumferenceCm: '17.0 - 19.0 cm',
    usagePurpose: 'Tay nhỏ, nữ, thiếu niên hoặc đánh tốc độ / thi đấu nhẹ',
  },
  {
    ozSize: '10oz',
    equivalentLetter: 'Size M',
    bodyWeightKg: '55 - 70 kg',
    handCircumferenceCm: '19.0 - 21.0 cm',
    usagePurpose: 'Tập kỹ thuật, đấm bao cát & đích đấm (Phổ biến nhất)',
  },
  {
    ozSize: '12oz',
    equivalentLetter: 'Size L / XL',
    bodyWeightKg: 'Trên 70 kg (70 - 85+ kg)',
    handCircumferenceCm: '21.0 - 23.5 cm',
    usagePurpose: 'Sparring đối kháng, tập lực mạnh & bảo vệ khớp cổ tay tối đa',
  },
];

// Bảng dữ liệu Găng Tay Boxing / MMA / Karate theo Size Chữ (S, M, L, XL)
export const BOXING_LETTER_SIZE_DATA: BoxingLetterSizeRow[] = [
  {
    letterSize: 'S',
    equivalentOz: 'Tương đương 8oz',
    handWidthCm: '7.5 - 8.2 cm',
    handLengthCm: '16.5 - 17.8 cm',
    recommendedUser: 'Nữ / Thiếu niên / Bàn tay nhỏ gọn',
  },
  {
    letterSize: 'M',
    equivalentOz: 'Tương đương 10oz',
    handWidthCm: '8.3 - 9.0 cm',
    handLengthCm: '17.9 - 19.0 cm',
    recommendedUser: 'Nam & Nữ bàn tay vừa (Size phổ thông)',
  },
  {
    letterSize: 'L',
    equivalentOz: 'Tương đương 10oz - 12oz',
    handWidthCm: '9.1 - 9.8 cm',
    handLengthCm: '19.1 - 20.3 cm',
    recommendedUser: 'Nam bàn tay lớn / Có quấn băng đa dày',
  },
  {
    letterSize: 'XL',
    equivalentOz: 'Tương đương 12oz - 14oz',
    handWidthCm: '9.9 - 10.8 cm',
    handLengthCm: '20.4 - 22.0 cm',
    recommendedUser: 'Nam bàn tay rất lớn / Tập đối kháng nặng',
  },
];

// Bảng dữ liệu Thông Số Trọng Lượng Vợt Cầu Lông (3U, 4U, 5U)
export const RACKET_WEIGHT_SIZE_DATA: RacketWeightSizeRow[] = [
  {
    specCode: '3U',
    weightGrams: '85 - 89g',
    wristStrength: 'Khỏe / Bán chuyên - Chuyên nghiệp',
    playStyle: 'Thiên công, đập cầu uy lực & đầm tay (cần lực cổ tay tốt)',
  },
  {
    specCode: '4U',
    weightGrams: '80 - 84g',
    wristStrength: 'Trung bình - Khá (Phổ biến nhất)',
    playStyle: 'Công thủ toàn diện, cân bằng giữa tấn công và xoay trở nhanh',
  },
  {
    specCode: '5U',
    weightGrams: '75 - 79g',
    wristStrength: 'Yếu / Người mới tập / Nữ',
    playStyle: 'Siêu nhẹ, linh hoạt, bắt lưới & phản tạt nhanh không mỏi tay',
  },
];
