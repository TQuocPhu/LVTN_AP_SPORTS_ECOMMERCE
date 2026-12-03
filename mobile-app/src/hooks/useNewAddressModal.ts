import { useCallback, useEffect, useMemo, useState } from 'react';
import { useWindowDimensions } from 'react-native';
import { GhnDistrict, GhnProvince, GhnWard, ShippingAddress } from '../types';
import { addressController } from '../controllers/address-controller';
import { appAlert } from '../context/AlertContext';
import { useKeyboardOffset } from './useKeyboardOffset';

export type ActiveLocationPicker = 'province' | 'district' | 'ward' | null;
export type MobileGpsStatus = 'idle' | 'success' | 'error';

interface UseNewAddressModalParams {
  visible: boolean;
  addresses: ShippingAddress[];
  addressText: string;
  provinces: GhnProvince[];
  districts: GhnDistrict[];
  wards: GhnWard[];
  selectedProvinceId: number | null;
  selectedDistrictId: number | null;
  selectedWardCode: string | null;
  onClose: () => void;
  onSubmit: (coords?: { latitude?: number; longitude?: number }) => void;
}

export const useNewAddressModal = ({
  visible,
  addresses,
  addressText,
  provinces,
  districts,
  wards,
  selectedProvinceId,
  selectedDistrictId,
  selectedWardCode,
  onClose,
  onSubmit,
}: UseNewAddressModalParams) => {
  const { height: windowHeight } = useWindowDimensions();
  const { scrollRef, keyboardHeight, scrollToEndOnFocus } = useKeyboardOffset();

  const [mode, setMode] = useState<'list' | 'new'>(addresses.length > 0 ? 'list' : 'new');
  const [activePicker, setActivePicker] = useState<ActiveLocationPicker>(null);
  const [pickerSearch, setPickerSearch] = useState<string>('');
  const [previewLat, setPreviewLat] = useState<number | undefined>(undefined);
  const [previewLon, setPreviewLon] = useState<number | undefined>(undefined);
  const [gpsStatus, setGpsStatus] = useState<MobileGpsStatus>('idle');
  const [gpsMessage, setGpsMessage] = useState<string | null>(null);
  const [isGeocoding, setIsGeocoding] = useState<boolean>(false);

  const selectedProvince = useMemo(
    () => provinces.find((p) => p.ProvinceID === selectedProvinceId),
    [provinces, selectedProvinceId]
  );
  const selectedDistrict = useMemo(
    () => districts.find((d) => d.DistrictID === selectedDistrictId),
    [districts, selectedDistrictId]
  );
  const selectedWard = useMemo(
    () => wards.find((w) => w.WardCode === selectedWardCode),
    [wards, selectedWardCode]
  );

  // Tự động reset tọa độ preview khi người dùng sửa địa chỉ chi tiết hoặc thay đổi 3 cấp GHN
  useEffect(() => {
    setPreviewLat(undefined);
    setPreviewLon(undefined);
    setGpsStatus('idle');
    setGpsMessage(null);
  }, [addressText, selectedProvinceId, selectedDistrictId, selectedWardCode, visible]);

  const handlePreviewGPS = useCallback(async () => {
    if (!selectedProvince || !selectedDistrict || !selectedWard) {
      appAlert('Thiếu địa giới GHN', 'Vui lòng chọn đủ Tỉnh/Thành phố, Quận/Huyện và Phường/Xã trước.');
      return;
    }
    if (!addressText.trim()) {
      appAlert('Thiếu địa chỉ', 'Vui lòng nhập số nhà, hẻm, tên đường trước khi kiểm tra định vị.');
      return;
    }

    setIsGeocoding(true);
    setGpsMessage(null);
    try {
      const res = await addressController.resolveAddressGps({
        address: addressText.trim(),
        provinceName: selectedProvince.ProvinceName,
        districtName: selectedDistrict.DistrictName,
        wardName: selectedWard.WardName,
      });
      const data = res?.data;
      if (data) {
        if (!data.provinceMatched) {
          setGpsStatus('error');
          setGpsMessage(
            data.message || 'Địa chỉ chi tiết không khớp với Tỉnh/Thành phố GHN đã chọn.'
          );
          return;
        }
        if (data.matched && data.latitude && data.longitude) {
          setPreviewLat(data.latitude);
          setPreviewLon(data.longitude);
          setGpsStatus('success');
          setGpsMessage('Đã định vị GPS');
          return;
        }
        setGpsStatus('idle');
        setGpsMessage(data.message || 'Chưa định vị được, hệ thống sẽ thử lại khi lưu.');
      }
    } catch {
      setGpsStatus('error');
      setGpsMessage('Không thể kiểm tra định vị lúc này, hệ thống sẽ tự xử lý khi lưu.');
    } finally {
      setIsGeocoding(false);
    }
  }, [addressText, selectedProvince, selectedDistrict, selectedWard]);

  const handlePressSave = useCallback(() => {
    if (gpsStatus === 'error' && gpsMessage && previewLat == null) {
      appAlert('Địa chỉ không khớp Tỉnh GHN', gpsMessage);
      return;
    }
    onSubmit(
      previewLat !== undefined && previewLon !== undefined
        ? { latitude: previewLat, longitude: previewLon }
        : undefined
    );
  }, [gpsStatus, gpsMessage, previewLat, previewLon, onSubmit]);

  const filteredPickerItems = useMemo(() => {
    const q = pickerSearch.trim().toLowerCase();
    if (activePicker === 'province') {
      return provinces
        .filter((p) => !q || p.ProvinceName.toLowerCase().includes(q))
        .map((p) => ({ key: String(p.ProvinceID), label: p.ProvinceName, id: p.ProvinceID }));
    }
    if (activePicker === 'district') {
      return districts
        .filter((d) => !q || d.DistrictName.toLowerCase().includes(q))
        .map((d) => ({ key: String(d.DistrictID), label: d.DistrictName, id: d.DistrictID }));
    }
    if (activePicker === 'ward') {
      return wards
        .filter((w) => !q || w.WardName.toLowerCase().includes(q))
        .map((w) => ({ key: w.WardCode, label: w.WardName, code: w.WardCode }));
    }
    return [];
  }, [activePicker, pickerSearch, provinces, districts, wards]);

  const openPicker = useCallback(
    (picker: ActiveLocationPicker) => {
      if (picker === 'district' && !selectedProvinceId) return;
      if (picker === 'ward' && !selectedDistrictId) return;
      setPickerSearch('');
      setActivePicker((prev) => (prev === picker ? null : picker));
    },
    [selectedProvinceId, selectedDistrictId]
  );

  const closePicker = useCallback(() => {
    setActivePicker(null);
    setPickerSearch('');
  }, []);

  const handleClose = useCallback(() => {
    closePicker();
    onClose();
  }, [closePicker, onClose]);

  const modalMaxHeight =
    keyboardHeight > 0
      ? Math.max(280, windowHeight - keyboardHeight - 40)
      : Math.round(windowHeight * 0.88);

  return {
    scrollRef,
    keyboardHeight,
    modalMaxHeight,
    scrollToEndOnFocus,
    mode,
    setMode,
    activePicker,
    pickerSearch,
    setPickerSearch,
    selectedProvince,
    selectedDistrict,
    selectedWard,
    filteredPickerItems,
    openPicker,
    closePicker,
    handleClose,
    previewLat,
    previewLon,
    gpsStatus,
    gpsMessage,
    isGeocoding,
    handlePreviewGPS,
    handlePressSave,
  };
};
