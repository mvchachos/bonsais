"use client";

import { useId } from "react";
import { ActionIcon } from "./action-icon";
import { Modal, ModalButton } from "./modal";
import { SubmitButton } from "./submit-button";

export function DeleteButton({ label, subject, confirmMessage, close }: {
  label: string; subject: string; confirmMessage: string; close: string;
}) {
  const id = useId();

  return (
    <>
      <ModalButton className="danger icon-button" label={`${label}: ${subject}`} target={id}>
        <ActionIcon name="delete" />
      </ModalButton>
      <Modal id={id} title={label} close={close} className="confirm-delete">
        <strong>{subject}</strong>
        <p>{confirmMessage}</p>
        <SubmitButton className="danger"><ActionIcon name="delete" />{label}</SubmitButton>
      </Modal>
    </>
  );
}
