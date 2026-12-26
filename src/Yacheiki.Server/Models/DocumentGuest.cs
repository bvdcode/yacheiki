namespace Yacheiki.Server.Models
{
    internal record DocumentGuest(Guid LinkId, bool CanEdit)
    {
        public Guid Id => LinkId;
        public string Name => "Guest " + LinkId.ToString("N")[..6];
    }
}
