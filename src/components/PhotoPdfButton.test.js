import { fireEvent, render, screen } from '@testing-library/react';
import PhotoPdfButton from './PhotoPdfButton';

test('empty selections are disabled with an explanation', () => {
  render(<PhotoPdfButton count={0} phaseLabel="Avant" onClick={jest.fn()} />);
  const button = screen.getByRole('button', { name: /phase Avant/ });
  expect(button).toBeDisabled();
  expect(button).toHaveAttribute('title', 'Aucune photo a telecharger');
});

test('global download is labelled and responds to clicks', () => {
  const onClick = jest.fn();
  render(<PhotoPdfButton all count={3} onClick={onClick} />);
  fireEvent.click(screen.getByRole('button', { name: 'Telecharger toutes les photos en PDF' }));
  expect(onClick).toHaveBeenCalledTimes(1);
});

test('generation disables the button and exposes its busy state', () => {
  render(<PhotoPdfButton count={2} phaseLabel="En cours" busy disabled />);
  const button = screen.getByRole('button');
  expect(button).toBeDisabled();
  expect(button).toHaveAttribute('aria-busy', 'true');
  expect(button).toHaveTextContent('Génération');
});
