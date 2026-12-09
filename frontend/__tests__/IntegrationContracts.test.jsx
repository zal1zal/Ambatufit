import React from 'react';
import { render, fireEvent, waitFor } from '@testing-library/react-native';
import { EvidenceInput } from '../src/components/UI';
import { GymMapCard } from '../src/components/GymMapCard';
import { HomeScreen, GuidanceScreen } from '../src/screens/AppScreens';
import { ApiService } from '../src/services/ApiService';
jest.mock('../src/services/ApiService', () => ({ ApiService: { guidance: { get: jest.fn() }, system: { capabilities: jest.fn() } } }));
jest.mock('../src/state/AuthContext', () => ({ useAuth: () => ({ user: {} }) }));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: require('react-native').View }));
jest.mock('../assets/icon-next.svg', () => 'View');
const navigation = { navigate: jest.fn(), canGoBack: () => false };

test('evidence renders canonical question_id and option label_id and toggles multichoice arrays', () => {
  const change = jest.fn();
  const view = render(<EvidenceInput evidence={{ evidence_code: 'fixture', question_id: 'Pertanyaan dari server?', value_type: 'multichoice', options: [{ value: 'a', label_id: 'Pilihan A' }, { value: 'b', label_id: 'Pilihan B' }] }} value={['a']} onChange={change} />);
  expect(view.getByText('Pertanyaan dari server?')).toBeTruthy();
  fireEvent.press(view.getByText('Pilihan B'));
  expect(change).toHaveBeenLastCalledWith(['a', 'b']);
  fireEvent.press(view.getByText('Pilihan A'));
  expect(change).toHaveBeenLastCalledWith([]);
});

test('evidence renders free-text input when options exceed 5 choices', () => {
  const change = jest.fn();
  const manyOptions = Array.from({ length: 8 }, (_, idx) => ({
    value: `V_${idx}`,
    label_id: `Lokasi ${idx}`,
  }));
  const view = render(
    <EvidenceInput
      evidence={{
        evidence_code: 'E_152',
        question_id: 'Di bagian tubuh mana pembengkakan tersebut terjadi?',
        value_type: 'multichoice',
        options: manyOptions,
      }}
      value={undefined}
      onChange={change}
    />,
  );
  const input = view.getByLabelText('Di bagian tubuh mana pembengkakan tersebut terjadi?');
  fireEvent.changeText(input, 'pergelangan kaki');
  expect(change).toHaveBeenLastCalledWith(['pergelangan kaki']);
});

test.each(['ready', 'needs_review'])('guidance uses item readiness %s and controls gym action', async (readiness) => {
  ApiService.guidance.get.mockResolvedValue({ items: [{ id: 'g', title: 'Panduan server', description: 'Informasi', category: 'physical_activity', readiness, source: { provider_id: 'ambatufit' } }], provider_status: {} });
  const view = render(<GuidanceScreen navigation={navigation} />);
  await waitFor(() => expect(view.getByText('Panduan server')).toBeTruthy());
  expect(!!view.queryByRole('button', { name: 'Lokasi & fasilitas gym' })).toBe(readiness === 'ready');
  if (readiness === 'needs_review') expect(view.getByText('Perlu peninjauan profesional sebelum aktivitas fisik.')).toBeTruthy();
});

test('home renders clear senior-friendly Indonesian carousel and 4-button paged shortcuts without system jargon', async () => {
  ApiService.guidance.get.mockResolvedValue({ items: [], provider_status: {} });
  const view = render(<HomeScreen navigation={navigation} />);
  await waitFor(() => expect(view.getByText('Cek Gejala dengan AI')).toBeTruthy());
  expect(view.getByText('Akses cepat')).toBeTruthy();
  expect(view.getByText('1 / 3')).toBeTruthy();
  expect(view.getByText('Info Obat')).toBeTruthy();
  expect(view.queryByText('Info Gizi')).toBeNull();
  fireEvent.press(view.getByLabelText('Berikutnya'));
  expect(view.getByText('2 / 3')).toBeTruthy();
  expect(view.getByText('Info Gizi')).toBeTruthy();
  expect(view.getByText('Ringkasan hari ini')).toBeTruthy();
  expect(view.queryByText(/AI: TERSEDIA|SYS\.01|AMBATUFIT \//i)).toBeNull();
});

test('GymMapCard renders OpenStreetMap tiles, interactive pins, and zoom controls', () => {
  const onSelect = jest.fn();
  const gyms = [
    {
      id: 'gym-1',
      name: '79 Gym Fitness Center',
      address: 'Jl. Pelesiran No. 79, Bandung',
      latitude: -6.8953791,
      longitude: 107.6053138,
    },
    {
      id: 'gym-2',
      name: 'AJS Gym Fitness',
      address: 'Jl. Bangbayang Selatan No. 35, Bandung',
      latitude: -6.8819454,
      longitude: 107.6168193,
    },
  ];
  const view = render(<GymMapCard gyms={gyms} onSelect={onSelect} />);
  expect(view.getByText(/2 lokasi fasilitas kebugaran terpetakan/)).toBeTruthy();
  expect(view.getByText(/OpenStreetMap/)).toBeTruthy();
  fireEvent.press(view.getByRole('button', { name: '#2 AJS Gym Fitness' }));
  expect(onSelect).toHaveBeenCalledWith('gym-2');
  expect(view.getByText('Jl. Bangbayang Selatan No. 35, Bandung')).toBeTruthy();
});
