import Image from 'next/image';

/** Logo officiel : ni redessiné, ni recoloré, sur une plaque blanche en mode sombre. */
export default function LogoCrf({ height = 28 }: { height?: number }) {
    return (
        <span className="logo-crf">
            <Image
                src="/logo-croix-rouge-francaise.png"
                alt="Croix-Rouge française"
                width={Math.round((1806 / 390) * height)}
                height={height}
                priority
            />
        </span>
    );
}
