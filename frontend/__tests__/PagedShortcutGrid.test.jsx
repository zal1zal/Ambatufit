import React from 'react';
import { render, fireEvent } from '@testing-library/react-native';
import { PagedShortcutGrid } from '../src/components/PagedShortcutGrid';

const sampleItems = [
  { key: '1', label: 'Cek Gejala', route: 'SymptomAssessment' },
  { key: '2', label: 'Rencana', route: 'PersonalizedPlan' },
  { key: '3', label: 'Nutrisi', route: 'Nutrition' },
  { key: '4', label: 'Gym', route: 'Gyms' },
  { key: '5', label: 'Info Obat', route: 'Medications' },
  { key: '6', label: 'Penyakit', route: 'DiseaseSearch' },
  { key: '7', label: 'Asisten AI', route: 'AssistantChat' },
  { key: '8', label: 'Konsultasi', route: 'Professionals' },
  { key: '9', label: 'Panduan', route: 'Guidance' },
  { key: '10', label: 'Progres', route: 'Progress' },
];

describe('PagedShortcutGrid', () => {
  test('renders max 4 items per page and paginates with Sebelumnya / Berikutnya controls', () => {
    const onSelectItem = jest.fn();
    const view = render(
      <PagedShortcutGrid title="Akses cepat" items={sampleItems} pageSize={4} onSelectItem={onSelectItem} />,
    );

    // Page 1: items 1-4
    expect(view.getByText('1 / 3')).toBeTruthy();
    expect(view.getByText('Cek Gejala')).toBeTruthy();
    expect(view.getByText('Gym')).toBeTruthy();
    expect(view.queryByText('Info Obat')).toBeNull();

    // Pressing tile triggers onSelectItem
    fireEvent.press(view.getByText('Nutrisi'));
    expect(onSelectItem).toHaveBeenCalledWith(expect.objectContaining({ key: '3', label: 'Nutrisi' }));

    // Next -> Page 2: items 5-8
    fireEvent.press(view.getByLabelText('Berikutnya'));
    expect(view.getByText('2 / 3')).toBeTruthy();
    expect(view.getByText('Info Obat')).toBeTruthy();
    expect(view.getByText('Konsultasi')).toBeTruthy();
    expect(view.queryByText('Cek Gejala')).toBeNull();

    // Next -> Page 3: items 9-10
    fireEvent.press(view.getByLabelText('Berikutnya'));
    expect(view.getByText('3 / 3')).toBeTruthy();
    expect(view.getByText('Panduan')).toBeTruthy();
    expect(view.getByText('Progres')).toBeTruthy();

    // Previous -> back to Page 2
    fireEvent.press(view.getByLabelText('Sebelumnya'));
    expect(view.getByText('2 / 3')).toBeTruthy();
    expect(view.getByText('Asisten AI')).toBeTruthy();
  });
});
